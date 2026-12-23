// ===== ربات فروشگاه ضیایی =====
// فاکتورها و مشتری‌ها در یک فایل JSON روی همین سرور ذخیره می‌شوند.
// نسخه PDF فاکتور به مشتری در تلگرام فرستاده می‌شود.
// توکن ربات از Environment Variable خوانده می‌شود (نه از داخل کد).

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_ID ? Number(process.env.ADMIN_ID) : null;

if (!BOT_TOKEN) {
  console.error('❌ متغیر BOT_TOKEN تنظیم نشده است.');
  process.exit(1);
}

// ===== ذخیره‌سازی فایلی =====
const DATA_DIR = path.join(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const INVOICES_DIR = path.join(DATA_DIR, 'invoices');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(INVOICES_DIR, { recursive: true });
}

function loadStore() {
  try {
    return JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
  } catch {
    return { customers: {} };
  }
}

function saveStore(store) {
  fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2));
}

// ===== تلگرام =====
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

// ===== مشتری =====
function saveCustomer(user) {
  ensureDirs();
  const store = loadStore();
  const existing = store.customers[user.id];
  if (existing) {
    existing.first_name = user.first_name ?? existing.first_name;
    existing.username = user.username ?? existing.username;
    saveStore(store);
    return existing;
  }
  const ids = Object.values(store.customers).map((c) => c.id || 0);
  const newId = (ids.length ? Math.max(...ids) : 0) + 1;
  const customer = {
    id: newId,
    telegram_id: user.id,
    first_name: user.first_name ?? '',
    username: user.username ?? null,
    phone: null,
    created_at: new Date().toISOString(),
    invoices: [],
  };
  store.customers[user.id] = customer;
  saveStore(store);
  return customer;
}

function getCustomer(telegramId) {
  const store = loadStore();
  return store.customers[telegramId] || null;
}

// ===== PDF =====
const FONT_PATH = path.join(__dirname, 'fonts', 'Vazirmatn-Regular.ttf');

function generatePdf(invoice, customer, filePath) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A5', margin: 40 });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);
    if (fs.existsSync(FONT_PATH)) {
      doc.registerFont('Vazir', FONT_PATH);
      doc.font('Vazir');
    }
    doc.fontSize(18).text('فروشگاه ضیایی', { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(11).text(`شماره فاکتور: ${invoice.id}`);
    doc.text(`مشتری: ${customer.first_name}`);
    doc.text(`تاریخ: ${new Date(invoice.created_at).toLocaleString('fa-IR')}`);
    doc.moveDown(0.5);
    doc.text(`شرح: ${invoice.description}`);
    doc.text(`مبلغ: ${invoice.total}`);
    doc.text(`وضعیت: ${invoice.status === 'unpaid' ? 'پرداخت نشده' : 'پرداخت شده'}`);
    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

async function sendDocument(chatId, filePath, caption) {
  const buffer = fs.readFileSync(filePath);
  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('caption', caption);
  form.append('document', new Blob([buffer], { type: 'application/pdf' }), path.basename(filePath));
  const response = await fetch(`${telegramUrl}/sendDocument`, {
    method: 'POST',
    body: form,
  });
  return response.json();
}

// ===== ثبت فاکتور =====
async function createInvoice(customerTelegramId, total, description, replyChatId) {
  ensureDirs();
  const store = loadStore();
  const customer = store.customers[customerTelegramId];
  if (!customer) {
    await callApi('sendMessage', {
      chat_id: replyChatId,
      text: '❌ این مشتری در سیستم ثبت نشده است. اول باید /start بزند.',
    });
    return;
  }

  const invoice = {
    id: Date.now(),
    customer_telegram_id: customerTelegramId,
    description,
    total,
    status: 'unpaid',
    created_at: new Date().toISOString(),
  };

  const pdfPath = path.join(INVOICES_DIR, `invoice-${invoice.id}.pdf`);
  await generatePdf(invoice, customer, pdfPath);
  invoice.pdf_path = pdfPath;

  customer.invoices = customer.invoices || [];
  customer.invoices.push(invoice);
  saveStore(store);

  // ارسال PDF به مشتری
  await sendDocument(customer.telegram_id, pdfPath, `فاکتور شماره ${invoice.id}`);

  // تأیید به ادمین
  if (replyChatId !== customer.telegram_id) {
    await callApi('sendMessage', {
      chat_id: replyChatId,
      text: `✅ فاکتور ${invoice.id} برای ${customer.first_name} ثبت و ارسال شد.`,
    });
  }
}

// ===== پردازش پیام‌ها =====
async function handleUpdate(update) {
  const message = update.message;
  if (!message || !message.from) return;

  const text = (message.text ?? '').trim();
  const fromId = message.from.id;

  if (text === '/start') {
    const customer = saveCustomer(message.from);
    await callApi('sendMessage', {
      chat_id: message.chat.id,
      text:
        `سلام ${customer.first_name} عزیز 🌸\n\n` +
        `به فروشگاه ضیایی خوش آمدید.\n` +
        `شماره مشتری شما: ${customer.id}`,
    });
    return;
  }

  if (text.startsWith('/factor')) {
    if (ADMIN_ID && fromId !== ADMIN_ID) {
      await callApi('sendMessage', {
        chat_id: message.chat.id,
        text: '❌ شما دسترسی به ثبت فاکتور ندارید.',
      });
      return;
    }

    const parts = text.split(/\s+/);
    // /factor <telegram_id> <total> <description...>
    if (parts.length < 4) {
      await callApi('sendMessage', {
        chat_id: message.chat.id,
        text: 'فرمت: /factor <شماره_تلگرام_مشتری> <مبلغ> <شرح>\nمثال: /factor 123456789 150000 شال مشکی',
      });
      return;
    }

    const customerTelegramId = Number(parts[1]);
    const total = parts[2];
    const description = parts.slice(3).join(' ');

    if (!customerTelegramId || !getCustomer(customerTelegramId)) {
      await callApi('sendMessage', {
        chat_id: message.chat.id,
        text: '❌ مشتری با این شماره تلگرام در سیستم نیست.',
      });
      return;
    }

    try {
      await createInvoice(customerTelegramId, total, description, message.chat.id);
    } catch (error) {
      console.error('❌ خطا در ثبت فاکتور:', error.message);
      await callApi('sendMessage', {
        chat_id: message.chat.id,
        text: `❌ خطا: ${error.message}`,
      });
    }
    return;
  }

  if (text === '/help') {
    await callApi('sendMessage', {
      chat_id: message.chat.id,
      text:
        'دستورات:\n' +
        '/start - ثبت نام مشتری\n' +
        '/factor <id> <مبلغ> <شرح> - ثبت فاکتور و ارسال PDF (فقط ادمین)',
    });
  }
}

// ===== شروع =====
async function main() {
  ensureDirs();
  console.log('✅ ربات روشن شد (ذخیره فایلی + PDF).');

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
