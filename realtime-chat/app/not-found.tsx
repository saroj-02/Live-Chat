"use client";

import Link from "next/link";
import { MoveLeft, Home } from "lucide-react";
import { motion } from "framer-motion";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#070b14] overflow-hidden relative select-none">
      {/* Background Decor */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-indigo-600/10 rounded-full blur-[100px] pointer-events-none"></div>
      
      <div className="relative z-10 text-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <h1 className="text-[12rem] font-black text-white/5 leading-none tracking-tighter mb-[-4rem]">404</h1>
          <div className="space-y-4">
            <h2 className="text-4xl font-black text-white uppercase tracking-tight">LOST IN SPACE?</h2>
            <p className="text-[color:var(--text-secondary)] text-sm font-medium max-w-md mx-auto leading-relaxed">
              The page you are looking for doesn't exist or has been moved. 
              Let's get you back to the conversation.
            </p>
          </div>

          <div className="mt-12 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link 
              href="/"
              className="flex items-center gap-3 px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold transition-all shadow-lg shadow-blue-500/20 active:scale-95 group"
            >
              <Home size={18} className="group-hover:-translate-y-0.5 transition-transform" />
              BACK TO MESSAGES
            </Link>
            
            <button 
              onClick={() => window.history.back()}
              className="flex items-center gap-3 px-8 py-4 bg-white/5 hover:bg-white/10 text-white rounded-2xl font-bold border border-white/10 transition-all active:scale-95 group"
            >
              <MoveLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
              GO BACK
            </button>
          </div>
        </motion.div>
      </div>

      {/* Floating Elements (Subtle) */}
      <motion.div 
        animate={{ 
          y: [0, -20, 0],
          rotate: [0, 5, 0]
        }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        className="absolute top-1/4 right-[15%] w-12 h-12 border border-white/10 rounded-xl"
      />
      <motion.div 
        animate={{ 
          y: [0, 20, 0],
          rotate: [0, -5, 0]
        }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut", delay: 1 }}
        className="absolute bottom-1/4 left-[15%] w-8 h-8 bg-blue-600/10 rounded-full"
      />
    </div>
  );
}
