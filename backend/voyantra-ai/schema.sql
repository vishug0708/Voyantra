CREATE TABLE IF NOT EXISTS voyantra_ai_drafts (
  cache_key CHAR(64) CHARACTER SET ascii PRIMARY KEY,
  package_id VARCHAR(100) NOT NULL,
  payload JSON NOT NULL,
  generated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX by_package (package_id)
);
