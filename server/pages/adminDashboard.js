import { db } from '../config/db.js';

export default {
  id: 'admin:dashboard',
  render: async (user) => {
    // Only allow admin
    if (user.role !== 'admin') {
      return {
        text: '⚠️ Anda tidak memiliki hak akses administrator.',
        keyboard: [[['🏠 Menu Utama', 'home']]]
      };
    }

    const users = await db.getAllUsers();
    const txs = await db.getAllTransactions();
    const settings = await db.getSettings();

    const totalUsers = users.length;
    const completedTopups = txs.filter(t => t.type === 'topup' && t.status === 'completed');
    const totalRevenue = completedTopups.reduce((sum, t) => sum + t.amount, 0);

    const formatIDR = (val) => new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(val);

    const text = `
👑 <b>ADMINISTRATOR PANEL DASHBOARD</b>

Selamat datang di panel admin. Gunakan menu di bawah untuk mengelola operasional bot secara penuh.

━━━━━━━━━━━━━━━━━━
📊 <b>Statistik & Ringkasan Bot:</b>
• Total Pengguna Terdaftar: <b>${totalUsers} Pengaruh</b>
• Total Transaksi Sukses: <code>${completedTopups.length} Kali</code>
• Total Pendapatan QRIS: <b>${formatIDR(totalRevenue)}</b>
• Status DB: <code>${db.isMongo() ? '🟢 MongoDB Connected' : '🟡 JSON Database Fallback'}</code>

🔌 <b>Status Konfigurasi AutoGoPay:</b>
• API Key: <code>${settings.autoGoPayApiKey ? '✅ Terpasang' : '❌ Belum Diatur'}</code>
• QRIS Static: <code>${settings.autoGoPayQris ? '✅ Terpasang' : '❌ Belum Diatur'}</code>
• Webhook Path: <code>${settings.autoGoPayWebhook}</code>
━━━━━━━━━━━━━━━━━━

<i>Silakan pilih menu manajemen di bawah ini:</i>
`;

    const buttons = [
      [
        ['👥 Kelola User', 'admin:users'],
        ['📊 Statistik Detail', 'admin:stats']
      ],
      [
        ['💰 Atur Harga', 'admin:prices'],
        ['🔌 Atur AutoGoPay', 'admin:autogopay']
      ],
      [
        ['📣 Broadcast Pesan', 'admin:broadcast']
      ]
    ];

    return {
      text,
      keyboard: buttons
    };
  }
};
