import React from 'react';
import { Bot, MessageSquare, Terminal } from 'lucide-react';

export default function App() {
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-100 p-6 selection:bg-blue-600 selection:text-white">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl relative overflow-hidden text-center space-y-6">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 to-emerald-500" />
        
        {/* Decorative elements */}
        <div className="absolute -top-12 -right-12 w-24 h-24 bg-blue-500/10 rounded-full blur-xl pointer-events-none" />
        <div className="absolute -bottom-12 -left-12 w-24 h-24 bg-emerald-500/10 rounded-full blur-xl pointer-events-none" />

        <div className="flex justify-center">
          <div className="p-4 bg-slate-800 border border-slate-700 rounded-2xl text-blue-400 relative">
            <Bot className="w-12 h-12" />
            <span className="absolute bottom-1 right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight text-white font-sans">
            AutoInstaller Telegram Bot
          </h1>
          <p className="text-xs text-slate-400 max-w-xs mx-auto">
            Sistem berjalan sepenuhnya sebagai background service bot Telegram.
          </p>
        </div>

        <div className="bg-slate-950 border border-slate-850 rounded-xl p-4 text-left space-y-3 font-mono text-xs text-slate-300">
          <div className="flex items-center gap-2 text-emerald-400 font-bold">
            <Terminal className="w-4 h-4" />
            <span>Bot Engine Status</span>
          </div>
          <div className="space-y-1.5 text-[11px] text-slate-400">
            <div className="flex justify-between border-b border-slate-900 pb-1">
              <span>Environment:</span>
              <span className="text-white font-medium">Production ready</span>
            </div>
            <div className="flex justify-between border-b border-slate-900 pb-1">
              <span>Port:</span>
              <span className="text-white font-medium">3000 (Express API)</span>
            </div>
            <div className="flex justify-between">
              <span>Telegram Interface:</span>
              <span className="text-blue-400 font-medium font-sans">Inline Keyboard Menu</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 justify-center text-xs text-slate-500">
          <MessageSquare className="w-3.5 h-3.5 text-blue-500" />
          <span>Silakan buka & gunakan bot Anda langsung di Telegram</span>
        </div>
      </div>
    </div>
  );
}
