-- Card vault log (NOTES.md 2026-12-09): an opening is logged as 'attempted'
-- when the locked card is handed out, then turned into 'revealed' (it opened)
-- or 'failed' (wrong password / fingerprint) by the browser that tried.
alter table card_vault_log drop constraint if exists card_vault_log_action_check;
alter table card_vault_log add constraint card_vault_log_action_check
  check (action in ('saved', 'replaced', 'revealed', 'denied', 'deleted', 'vault_set', 'password_changed', 'fingerprint_added', 'fingerprint_removed', 'recovery_set', 'password_reset', 'attempted', 'failed'));
