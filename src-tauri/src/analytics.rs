use std::{fs, path::PathBuf, time::{SystemTime, UNIX_EPOCH}};

use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

const DB_FILE_NAME: &str = "behavior-history.sqlite3";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BehaviorEventPayload {
    pub event_type: String,
    pub occurred_at: i64,
    pub mode: String,
    pub intention: String,
    pub remaining_seconds: i64,
    pub completed_focus_sessions: i64,
    pub settings: serde_json::Value,
    pub metadata: Option<serde_json::Value>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BehaviorEventRecord {
    pub id: i64,
    pub event_type: String,
    pub occurred_at: i64,
    pub mode: String,
    pub intention: String,
    pub remaining_seconds: i64,
    pub completed_focus_sessions: i64,
    pub settings: serde_json::Value,
    pub metadata: Option<serde_json::Value>,
}

pub fn initialize_behavior_history(app: &AppHandle) -> Result<(), String> {
    let connection = open_connection(app)?;
    initialize_schema(&connection)
}

pub fn record_behavior_event(app: &AppHandle, payload: BehaviorEventPayload) -> Result<(), String> {
    let sanitized_payload = sanitize_payload(payload)?;
    let connection = open_connection(app)?;
    let settings_json = serde_json::to_string(&sanitized_payload.settings)
        .map_err(|error| format!("failed to encode behavior settings: {error}"))?;
    let metadata_json = sanitized_payload
        .metadata
        .as_ref()
        .map(serde_json::to_string)
        .transpose()
        .map_err(|error| format!("failed to encode behavior metadata: {error}"))?;

    connection
        .execute(
            "
            INSERT INTO behavior_events (
                event_type,
                occurred_at,
                mode,
                intention,
                remaining_seconds,
                completed_focus_sessions,
                settings_json,
                metadata_json
            )
            VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
            ",
            params![
                sanitized_payload.event_type,
                sanitized_payload.occurred_at,
                sanitized_payload.mode,
                sanitized_payload.intention,
                sanitized_payload.remaining_seconds,
                sanitized_payload.completed_focus_sessions,
                settings_json,
                metadata_json,
            ],
        )
        .map_err(|error| format!("failed to record behavior event: {error}"))?;

    Ok(())
}

pub fn list_behavior_events(app: &AppHandle, limit: u32) -> Result<Vec<BehaviorEventRecord>, String> {
    let safe_limit = limit.clamp(1, 500);
    let connection = open_connection(app)?;
    let mut statement = connection
        .prepare(
            "
            SELECT
                id,
                event_type,
                occurred_at,
                mode,
                intention,
                remaining_seconds,
                completed_focus_sessions,
                settings_json,
                metadata_json
            FROM behavior_events
            ORDER BY occurred_at DESC, id DESC
            LIMIT ?1
            ",
        )
        .map_err(|error| format!("failed to prepare history query: {error}"))?;

    let rows = statement
        .query_map([safe_limit], |row| {
            let settings_json: String = row.get(7)?;
            let metadata_json: Option<String> = row.get(8)?;

            Ok(BehaviorEventRecord {
                id: row.get(0)?,
                event_type: row.get(1)?,
                occurred_at: row.get(2)?,
                mode: row.get(3)?,
                intention: row.get(4)?,
                remaining_seconds: row.get(5)?,
                completed_focus_sessions: row.get(6)?,
                settings: serde_json::from_str(&settings_json).unwrap_or(serde_json::Value::Null),
                metadata: metadata_json.and_then(|value| serde_json::from_str(&value).ok()),
            })
        })
        .map_err(|error| format!("failed to query behavior history: {error}"))?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|error| format!("failed to collect behavior history rows: {error}"))
}

fn sanitize_payload(payload: BehaviorEventPayload) -> Result<BehaviorEventPayload, String> {
    let event_type = payload.event_type.trim().to_string();

    if event_type.is_empty() {
        return Err("behavior event type must not be empty".into());
    }

    let mode = payload.mode.trim().to_string();

    if mode.is_empty() {
        return Err("behavior mode must not be empty".into());
    }

    Ok(BehaviorEventPayload {
        event_type,
        occurred_at: if payload.occurred_at > 0 {
            payload.occurred_at
        } else {
            current_timestamp_ms()
        },
        mode,
        intention: payload.intention.trim().chars().take(120).collect(),
        remaining_seconds: payload.remaining_seconds.max(0),
        completed_focus_sessions: payload.completed_focus_sessions.max(0),
        settings: payload.settings,
        metadata: payload.metadata,
    })
}

fn open_connection(app: &AppHandle) -> Result<Connection, String> {
    let db_path = resolve_db_path(app)?;
    let connection = Connection::open(db_path)
        .map_err(|error| format!("failed to open behavior history database: {error}"))?;

    initialize_schema(&connection)?;

    Ok(connection)
}

fn resolve_db_path(app: &AppHandle) -> Result<PathBuf, String> {
    let app_data_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| format!("failed to resolve app data directory: {error}"))?;

    fs::create_dir_all(&app_data_dir)
        .map_err(|error| format!("failed to create app data directory: {error}"))?;

    Ok(app_data_dir.join(DB_FILE_NAME))
}

fn initialize_schema(connection: &Connection) -> Result<(), String> {
    connection
        .execute_batch(
            "
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS behavior_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                event_type TEXT NOT NULL,
                occurred_at INTEGER NOT NULL,
                mode TEXT NOT NULL,
                intention TEXT NOT NULL,
                remaining_seconds INTEGER NOT NULL,
                completed_focus_sessions INTEGER NOT NULL,
                settings_json TEXT NOT NULL,
                metadata_json TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_behavior_events_occurred_at
                ON behavior_events (occurred_at DESC);
            CREATE INDEX IF NOT EXISTS idx_behavior_events_event_type
                ON behavior_events (event_type);
            CREATE INDEX IF NOT EXISTS idx_behavior_events_mode
                ON behavior_events (mode);
            ",
        )
        .map_err(|error| format!("failed to initialize behavior history schema: {error}"))
}

fn current_timestamp_ms() -> i64 {
    match SystemTime::now().duration_since(UNIX_EPOCH) {
        Ok(duration) => duration.as_millis() as i64,
        Err(_) => 0,
    }
}