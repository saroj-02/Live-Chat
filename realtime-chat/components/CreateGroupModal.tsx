"use client";
import React, { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { X, Users, Search, Check, Loader2, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import clsx from "clsx";

interface User {
  _id: Id<"users">;
  name: string;
  image: string;
}

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  friends: User[] | undefined;
  clerkId: string;
  onGroupCreated: (conversationId: Id<"conversations">) => void;
}

export function CreateGroupModal({ isOpen, onClose, friends, clerkId, onGroupCreated }: CreateGroupModalProps) {
  const [step, setStep] = useState(1);
  const [groupName, setGroupName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<Id<"users">>>(new Set());
  const [isCreating, setIsCreating] = useState(false);
  const createGroup = useMutation(api.conversations.createGroup);

  if (!isOpen) return null;

  const toggleUser = (userId: Id<"users">) => {
    const next = new Set(selectedIds);
    if (next.has(userId)) {
      next.delete(userId);
    } else {
      next.add(userId);
    }
    setSelectedIds(next);
  };

  const handleNext = () => {
    if (selectedIds.size > 0) setStep(2);
  };

  const handleBack = () => {
    setStep(1);
  };

  const handleCreate = async () => {
    if (!groupName.trim() || selectedIds.size === 0) return;
    try {
      setIsCreating(true);
      const conversationId = await createGroup({
        name: groupName.trim(),
        memberIds: Array.from(selectedIds),
        clerkId,
      });
      onGroupCreated(conversationId as Id<"conversations">);
      onClose();
      // Reset state
      setStep(1);
      setGroupName("");
      setSelectedIds(new Set());
    } catch (error) {
      console.error("Failed to create group:", error);
    } finally {
      setIsCreating(false);
    }
  };

  const filteredFriends = friends?.filter(f => 
    f && f.name && f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedFriends = friends?.filter(f => f && f._id && selectedIds.has(f._id));

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-md"
          />
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: "spring", damping: 25, stiffness: 300 }}
            className="glass bg-[color:var(--sidebar-bg)] w-full max-w-md h-full md:h-[650px] md:rounded-[2.5rem] shadow-2xl overflow-hidden border border-[color:var(--border-color)] z-10 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-6 border-b border-[color:var(--border-color)] bg-[color:var(--header-bg)]/50">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-4">
                  <button onClick={onClose} className="p-2 -ml-2 text-[color:var(--text-secondary)] hover:text-blue-500 transition-colors">
                    <X size={24} />
                  </button>
                  <div>
                    <h2 className="text-xl font-black text-[color:var(--text-primary)] tracking-tight">
                      {step === 1 ? 'Add participants' : 'New group'}
                    </h2>
                    <p className="text-[10px] font-bold text-blue-500 uppercase tracking-widest">
                      {step === 1 ? `${selectedIds.size} selected` : 'Provide group details'}
                    </p>
                  </div>
                </div>
                {step === 2 && (
                   <button onClick={handleBack} className="text-xs font-black text-blue-500 uppercase tracking-widest hover:underline">
                      Back
                   </button>
                )}
              </div>

              {step === 1 && (
                <div className="space-y-4">
                   {/* Selected Chips */}
                   <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar min-h-[40px]">
                      <AnimatePresence mode="popLayout">
                        {selectedFriends?.map(friend => friend && (
                          <motion.div 
                            key={friend._id}
                            layout
                            initial={{ scale: 0.5, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.5, opacity: 0 }}
                            className="flex-shrink-0 relative group"
                            onClick={() => toggleUser(friend._id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') toggleUser(friend._id);
                            }}
                            role="button"
                            tabIndex={0}
                            aria-label={`Remove ${friend.name || 'user'}`}
                          >
                             <img src={friend.image || '/default-avatar.png'} className="w-12 h-12 rounded-full object-cover border-2 border-blue-500 shadow-lg cursor-pointer transition-transform group-hover:scale-95" alt={friend.name || 'User'} />
                             <div className="absolute -top-1 -right-1 bg-gray-800 text-white rounded-full p-0.5 shadow-md border border-white/20">
                                <X size={10} />
                             </div>
                             <span className="text-[9px] font-bold text-[color:var(--text-secondary)] block text-center mt-1 w-12 truncate">{friend.name?.split(' ')[0] || 'User'}</span>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                   </div>
                   {/* Search input */}
                   <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[color:var(--text-secondary)]" size={18} />
                      <input 
                        type="text"
                        placeholder="Search name..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full bg-[color:var(--input-bg)]/50 border border-[color:var(--border-color)] rounded-2xl py-3 pl-12 pr-4 text-sm font-bold text-[color:var(--text-primary)] outline-none focus:border-blue-500 transition-all"
                      />
                   </div>
                </div>
              )}
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-0">
               {step === 1 ? (
                  <div className="divide-y divide-[color:var(--border-color)]/30">
                     {filteredFriends?.map((friend, idx) => (
                        <motion.div 
                          key={friend._id}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.02 }}
                          onClick={() => toggleUser(friend._id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') toggleUser(friend._id);
                          }}
                          role="button"
                          tabIndex={0}
                          aria-label={`Select ${friend.name || 'user'}`}
                          className={clsx("flex items-center gap-4 px-6 py-4 cursor-pointer transition-all hover:bg-[color:var(--item-hover-bg)] group focus:bg-[color:var(--item-hover-bg)] outline-none", {
                            "bg-blue-500/5": selectedIds.has(friend._id)
                          })}
                        >
                          <div className="relative">
                            <img src={friend.image || '/default-avatar.png'} className="w-12 h-12 rounded-full object-cover shadow-md" alt={friend.name} />
                            {selectedIds.has(friend._id) && (
                               <motion.div 
                                 initial={{ scale: 0 }} 
                                 animate={{ scale: 1 }} 
                                 className="absolute -bottom-1 -right-1 bg-green-500 text-white rounded-full p-1 border-2 border-[color:var(--sidebar-bg)] shadow-md"
                               >
                                  <Check size={10} />
                               </motion.div>
                            )}
                          </div>
                          <div className="flex-1 border-b border-[color:var(--border-color)]/20 py-1">
                             <h4 className="font-bold text-[color:var(--text-primary)]">{friend.name}</h4>
                             <p className="text-xs text-[color:var(--text-secondary)] opacity-70">Hey there! I am using Sarreya.</p>
                          </div>
                        </motion.div>
                     ))}
                     {(!filteredFriends || filteredFriends.length === 0) && (
                        <div className="text-center py-20 px-10">
                           <p className="text-sm font-bold text-[color:var(--text-secondary)] opacity-50 uppercase tracking-widest">No contacts found</p>
                        </div>
                     )}
                  </div>
               ) : (
                  <div className="p-8 space-y-10 animate-scaleIn">
                     <div className="flex flex-col items-center gap-6">
                        <div className="w-40 h-40 rounded-[3rem] bg-[color:var(--input-bg)] border-2 border-dashed border-[color:var(--border-color)] flex flex-col items-center justify-center text-[color:var(--text-secondary)] group hover:border-blue-500 transition-all cursor-pointer relative overflow-hidden shadow-xl">
                            <Users size={48} className="group-hover:scale-110 transition-transform opacity-20" />
                            <span className="text-[10px] font-black uppercase tracking-widest mt-2 opacity-40">ADD ICON</span>
                            <div className="absolute inset-0 bg-blue-600/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                               <Check className="text-blue-600" size={32} />
                            </div>
                        </div>
                        <div className="w-full space-y-2">
                           <label className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-500 ml-1">Group Subject</label>
                           <input 
                             autoFocus
                             type="text"
                             placeholder="Type group subject here..."
                             value={groupName}
                             onChange={(e) => setGroupName(e.target.value)}
                             className="w-full bg-transparent border-b-2 border-blue-600 outline-none text-[color:var(--text-primary)] font-bold text-lg py-2 transition-all placeholder:opacity-30"
                           />
                           <p className="text-[10px] text-[color:var(--text-secondary)] font-medium opacity-60 ml-1">Provide a group subject and optional group icon</p>
                        </div>
                     </div>

                     <div className="space-y-4">
                        <label className="text-[10px] font-black uppercase tracking-[0.2em] text-blue-500 ml-1">Participants: {selectedIds.size}</label>
                        <div className="grid grid-cols-4 gap-4">
                           {selectedFriends?.map(friend => friend && (
                             <div key={friend._id} className="flex flex-col items-center gap-1">
                                <img src={friend.image || '/default-avatar.png'} className="w-12 h-12 rounded-full object-cover shadow-lg" alt={friend.name} />
                                <span className="text-[9px] font-bold text-[color:var(--text-secondary)] truncate w-full text-center">{friend.name?.split(' ')[0] || 'User'}</span>
                             </div>
                           ))}
                        </div>
                     </div>
                  </div>
               )}
            </div>

            {/* Floating Action Button */}
            <div className="p-6 flex justify-end">
               <button 
                onClick={step === 1 ? handleNext : handleCreate}
                disabled={step === 1 ? selectedIds.size === 0 : !groupName.trim() || isCreating}
                className={clsx("w-16 h-16 rounded-full flex items-center justify-center text-white shadow-2xl transition-all active-scale", {
                  "bg-green-500 hover:bg-green-600": step === 1,
                  "bg-blue-600 hover:bg-blue-700": step === 2,
                  "opacity-50 scale-90 cursor-not-allowed": step === 1 ? selectedIds.size === 0 : !groupName.trim() || isCreating
                })}
               >
                 {isCreating ? (
                   <Loader2 className="animate-spin" size={28} />
                 ) : step === 1 ? (
                   <ArrowRight size={28} />
                 ) : (
                   <Check size={28} />
                 )}
               </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
