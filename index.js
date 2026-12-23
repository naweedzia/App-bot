// ===== ربات فروشگاه ضیایی =====
// این برنامه به تلگرام وصل می‌شود و مشتری‌ها و فاکتورها را در دیتابیس نگه می‌دارد.
// توکن ربات و آدرس دیتابیس از Environment Variables خوانده می‌شوند (نه از داخل کد).

import pg from 'pg';

const BOT_TOKEN = process.env.BOT_TOKEN;
const DATABASE_URL = process.env.DATABASE_URL;

if (!BOT_TOKEN) {
  console.error('❌ متغیر BOT_TOKEN تنظیم نشده است.');
  process.exit(1);
}
if (!DATABASE_URL) {
  console.error('❌ متغیر DATABASE_URL تنظیم نشده است.');
  process.exit(1);
}

// ===== اتصال به دیتابیس =====
const db = new pg.Pool({ connectionString: DATABASE_URL });

// ===== ساختن جدول‌ها (اگر از قبل نباشند) =====
async function createTables() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS customers (
      id SERIAL PRIMARY KEY,
      telegram_id BIGINT UNIQUE NOT NULL,
      first_name TEXT NOT NULL DEFAULT '',
      username TEXT,
      phone TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS invoices (
      id SERIAL PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      items JSONB NOT NULL DEFAULT '[]',
      total BIGINT NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'unpaid',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
}

// ===== ارتباط با تلگرام =====
const telegramUrl = `https://api.telegram.org/bot${BOT_TOKEN}`;

async function callApi(method, body) {
  const response = await fetch(`${telegramUrl}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.json();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ===== ذخیره مشتری =====
// اگر مشتری قبلاً آمده باشد، اسمش به‌روز می‌شود و همان شماره قبلی را می‌گیرد.
async function saveCustomer(user) {
  const result = await db.query(
    `INSERT INTO customers (telegram_id, first_name, username)
     VALUES ($1, $2, $3)
     ON CONFLICT (telegram_id)
     DO UPDATE SET first_name = EXCLUDED.first_name, username = EXCLUDED.username
     RETURNING id, first_name`,
    [user.id, user.first_name ?? '', user.username ?? null]
  );
  return result.rows[0];
}

// ===== پاسخ به پیام‌های کاربر =====
async function handleUpdate(update) {
  const message = update.message;
  if (!message || !message.from) return;

  const text = (message.text ?? '').trim();

  if (text === '/start') {
    const customer = await saveCustomer(message.from);
    await callApi('sendMessage', {
      chat_id: message.chat.id,
      text:
        `سلام ${customer.first_name} عزیز 🌸\n\n` +
        `به فروشگاه ضیایی خوش آمدید.\n` +
        `شماره مشتری شما: ${customer.id}`,
    });
  }
}

// ===== شروع کار ربات =====
async function main() {
  await createTables();
  console.log('✅ ربات روشن شد و به دیتابیس وصل است.');

  let offset = 0;

  while (true) {
    try {
      const data = await callApi('getUpdates', { offset, timeout: 30 });

      if (!data.ok) {
        console.error('❌ خطای تلگرام:', data.description);
        await sleep(3000);
        continue;
      }

      for (const update of data.result) {
        offset = update.update_id + 1;
        try {
          await handleUpdate(update);
        } catch (error) {
          console.error('❌ خطا در پردازش پیام:', error.message);
        }
      }
    } catch (error) {
      console.error('❌ خطای اتصال:', error.message);
      await sleep(3000);
    }
  }
}

main().catch((error) => {
  console.error('❌ ربات اجرا نشد:', error.message);
  process.exit(1);
});
