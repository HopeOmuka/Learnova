import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { db, dataDir } from './db.js';

type OutboxInput = { to: string; subject: string; body: string };

function smtpConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user || 'learnova@localhost';
  if (!host) return null;
  return { host, port, secure: port === 465, auth: user ? { user, pass: pass || '' } : undefined, from };
}

export function queueEmail(input: OutboxInput) {
  const info = db.prepare(
    "INSERT INTO email_outbox (to_email, subject, body, status) VALUES (?, ?, ?, 'queued')"
  ).run(input.to, input.subject, input.body);
  const id = Number(info.lastInsertRowid);
  const outDir = path.join(dataDir, 'outbox');
  fs.mkdirSync(outDir, { recursive: true });
  const safe = id + '-' + Date.now() + '.eml';
  const content = ['To: ' + input.to, 'From: ' + (process.env.SMTP_FROM || 'learnova@localhost'), 'Subject: ' + input.subject, '', input.body, ''].join('\n');
  fs.writeFileSync(path.join(outDir, safe), content, 'utf8');

  const cfg = smtpConfig();
  if (!cfg) {
    db.prepare("UPDATE email_outbox SET status = 'logged', sent_at = datetime('now') WHERE id = ?").run(id);
    return { id, status: 'logged' as const, delivery: 'outbox' as const };
  }

  // Fire-and-forget real delivery; local outbox remains the audit trail.
  void (async () => {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.host, port: cfg.port, secure: cfg.secure, auth: cfg.auth as any,
      });
      await transporter.sendMail({ from: cfg.from, to: input.to, subject: input.subject, text: input.body });
      db.prepare("UPDATE email_outbox SET status = 'sent', sent_at = datetime('now'), error = '' WHERE id = ?").run(id);
    } catch (e: any) {
      db.prepare("UPDATE email_outbox SET status = 'failed', error = ? WHERE id = ?").run(String(e?.message || e).slice(0, 500), id);
    }
  })();

  return { id, status: 'sending' as const, delivery: 'smtp' as const };
}
