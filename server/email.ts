import fs from 'node:fs';
import path from 'node:path';
import { db, dataDir } from './db.js';

type OutboxInput = { to: string; subject: string; body: string };

export function queueEmail(input: OutboxInput) {
  const info = db.prepare(
    "INSERT INTO email_outbox (to_email, subject, body, status) VALUES (?, ?, ?, 'queued')"
  ).run(input.to, input.subject, input.body);
  const id = Number(info.lastInsertRowid);
  const outDir = path.join(dataDir, 'outbox');
  fs.mkdirSync(outDir, { recursive: true });
  const safe = id + '-' + Date.now() + '.eml';
  const content = ['To: ' + input.to, 'Subject: ' + input.subject, '', input.body, ''].join('\n');
  fs.writeFileSync(path.join(outDir, safe), content, 'utf8');
  db.prepare("UPDATE email_outbox SET status = 'logged', sent_at = datetime('now') WHERE id = ?").run(id);
  return { id, status: 'logged' as const };
}
