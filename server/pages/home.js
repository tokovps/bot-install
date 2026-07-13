export default {
  id: 'home',
  render: async (user) => {
    const formattedBalance = new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0
    }).format(user.balance || 0);

    const text = `
🤖 <b>Pterodactyl & MySQL Installer Bot</b>

Selamat datang di bot instalasi otomatis tercepat dan teraman. Gunakan tombol di bawah ini untuk memulai instalasi atau mengisi saldo Anda.

━━━━━━━━━━━━━━━━━━
👤 <b>Akun Anda:</b>
• ID: <code>${user.telegramId}</code>
• Username: @${user.username || 'Tidak ada'}
• Saldo: <b>${formattedBalance}</b>
• Status: <code>${user.role === 'admin' ? '👑 Administrator' : '👤 Member'}</code>
━━━━━━━━━━━━━━━━━━

Silakan pilih layanan di bawah untuk melanjutkan:
`;

    const buttons = [
      [
        ['📦 Install Pterodactyl', 'install:panel'],
        ['🐬 Install MySQL', 'install:mysql']
      ],
      [
        ['💰 Saldo & Top Up', 'balance'],
        ['👤 Akun Saya', 'account']
      ],
      [
        ['❓ Bantuan', 'help']
      ]
    ];

    // If admin, append Admin Panel button
    if (user.role === 'admin') {
      buttons.push([['⚙️ Panel Admin', 'admin:dashboard']]);
    }

    return {
      text,
      keyboard: buttons
    };
  }
};
