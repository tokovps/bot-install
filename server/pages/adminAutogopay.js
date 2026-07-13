import { db } from '../config/db.js';

export default {
  id: 'admin:autogopay',
  render: async (user) => {
    if (user.role !== 'admin') {
      return { text: '⚠️ Akses ditolak.', keyboard: [[['🏠 Menu Utama', 'home']]] };
    }

    const settings = await db.getSettings();

    const text = `
🔌 <b>Konfigurasi Sistem Pembayaran AutoGoPay</b>

Atur kredensial integrasi gateway AutoGoPay untuk sistem top up otomatis menggunakan QRIS.

━━━━━━━━━━━━━━━━━━
⚙️ <b>Kredensial Aktif:</b>
• 🔑 API Key: <code>${settings.autoGoPayApiKey ? settings.autoGoPayApiKey.substring(0, 8) + '...' : '❌ Belum Diatur'}</code>
• 📦 Webhook URL: <code>${settings.autoGoPayWebhook}</code>
• 📲 QRIS String: <code>${settings.autoGoPayQris ? settings.autoGoPayQris.substring(0, 15) + '...' : '❌ Belum Diatur'}</code>
━━━━━━━━━━━━━━━━━━

💡 <b>Petunjuk Pengaturan:</b>
1. <b>API Key</b>: Masukkan API Key yang diperoleh dari dashboard dashboard.autogopay.com.
2. <b>QRIS String</b>: Copy & paste konten raw teks QRIS static Anda (yang diawali dengan <code>000201...</code>) ke bot ini. String ini digunakan untuk menghasilkan QRIS dinamis berbasis nominal transaksi!
3. <b>Webhook</b>: Setup webhook URL di dashboard AutoGoPay mengarah ke: <code>{URL_BOT_ANDA}/api/webhooks/gopay</code>

<i>Klik tombol di bawah ini untuk mengubah pengaturan secara interaktif.</i>
`;

    const buttons = [
      [
        ['🔑 Ubah API Key', 'admin:setgopay:apikey'],
        ['📲 Ubah QRIS String', 'admin:setgopay:qris']
      ],
      [
        ['⬅️ Dashboard Admin', 'admin:dashboard']
      ]
    ];

    return {
      text,
      keyboard: buttons
    };
  }
};
