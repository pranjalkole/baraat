CREATE TABLE IF NOT EXISTS whatsapp_messages (
    id TEXT PRIMARY KEY,
    wedding_id TEXT NOT NULL REFERENCES weddings(id) ON DELETE CASCADE,
    household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    phone_e164 TEXT NOT NULL,
    template_name TEXT NOT NULL,
    wa_message_id TEXT,
    status TEXT NOT NULL DEFAULT 'sent'
        CHECK (status IN ('sent', 'failed')),
    error_message TEXT,
    sent_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_wa_messages_wedding ON whatsapp_messages(wedding_id);
CREATE INDEX IF NOT EXISTS idx_wa_messages_household ON whatsapp_messages(household_id);
