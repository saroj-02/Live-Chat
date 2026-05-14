"use client";
import React from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { X, Users, MessageCircle, Phone, Video, MoreVertical, LogOut, UserPlus, Check, Search } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import clsx from "clsx";
import { useUser } from "@clerk/nextjs";

interface GroupInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversation: {
    _id: Id<"conversations">;
    name?: string;
    description?: string;
    isGroup?: boolean;
    members: Id<"users">[];
  } | null;
}

export function GroupInfoModal({ isOpen, onClose, conversation }: GroupInfoModalProps) {
  const { user: currentUser } = useUser();
  const memberDetails = useQuery(api.conversations.getMembers, isOpen && conversation ? { conversationId: conversation._id } : "skip");
  const friends = useQuery(api.friendRequests.getFriends, isOpen && conversation?.isGroup ? { clerkId: currentUser?.id } : "skip");
  
  const addMembers = useMutation(api.conversations.addMembers);
  const startCall = useMutation(api.calls.startCall);
  const initiateCall = useMutation(api.calls.initiateCall);
  const updateDescription = useMutation(api.conversations.updateGroupDescription);
  const updateGroupName = useMutation(api.conversations.updateGroupName);
  
  const [isAddingParticipants, setIsAddingParticipants] = React.useState(false);
  const [isEditingDescription, setIsEditingDescription] = React.useState(false);
  const [isEditingName, setIsEditingName] = React.useState(false);
  const [descriptionValue, setDescriptionValue] = React.useState(conversation?.description || "");
  const [nameValue, setNameValue] = React.useState(conversation?.name || "");
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = React.useState("");

  const currentUserDoc = useQuery(api.users.getUserByClerkId, { 
    clerkId: currentUser?.id || "" 
  });

  React.useEffect(() => {
    if (conversation?.description !== undefined && !isEditingDescription) {
      setDescriptionValue(conversation.description || "");
    }
  }, [conversation?.description, isEditingDescription]);

  React.useEffect(() => {
    if (conversation?.name !== undefined && !isEditingName) {
      setNameValue(conversation.name || "");
    }
  }, [conversation?.name, isEditingName]);

  const availableFriends = friends?.filter(f => 
    !conversation?.members.some(mId => mId.toString() === f._id.toString())
  ).filter(f => f.name.toLowerCase().includes(searchQuery.toLowerCase()));

  const handleAddParticipants = async () => {
    if (selectedIds.size === 0 || !conversation || !currentUserDoc) return;
    try {
      await addMembers({
        conversationId: conversation._id,
        memberIds: Array.from(selectedIds) as Id<"users">[],
        senderId: currentUserDoc._id,
      });
      setIsAddingParticipants(false);
      setSelectedIds(new Set());
    } catch (error) {
      console.error("Failed to add members:", error);
    }
  };
  
  const handleSaveDescription = async () => {
    if (!conversation || !currentUserDoc) return;
    try {
      await updateDescription({
        conversationId: conversation._id,
        description: descriptionValue,
        senderId: currentUserDoc._id,
      });
      setIsEditingDescription(false);
    } catch (error) {
      console.error("Failed to update description:", error);
    }
  };

  const handleSaveName = async () => {
    if (!conversation || !currentUserDoc || !nameValue.trim()) return;
    try {
      await updateGroupName({
        conversationId: conversation._id,
        name: nameValue.trim(),
        senderId: currentUserDoc._id,
      });
      setIsEditingName(false);
    } catch (error) {
      console.error("Failed to update name:", error);
    }
  };

  const handleCall = async (type: 'voice' | 'video', targetUserId?: Id<"users">) => {
    if (!currentUserDoc || !conversation) return;
    
    // Determine the receiver based on context
    // If targetUserId is provided, it's a direct call from the members list
    // Otherwise, if it's 1-on-1, find the other member
    // In a group call, receiverId remains undefined
    let receiverId = targetUserId;
    if (!receiverId && !conversation.isGroup) {
      receiverId = conversation.members.find(m => m.toString() !== currentUserDoc._id.toString());
    }
    
    // Abort if 1-on-1 but no receiver found
    if (!receiverId && !conversation.isGroup) return;

    try {
      const callArgs: any = {
        conversationId: conversation._id,
        type,
        clerkId: currentUserDoc.clerkId,
      };

      // Only add receiverId if it's a direct call
      if (receiverId) {
        callArgs.receiverId = receiverId;
      }

      // Smart Polyfill: try new, fallback to old if sync delayed
      try {
        await initiateCall(callArgs);
      } catch (error: any) {
        if (error.message?.includes("Could not find public function")) {
          console.warn("initiateCall not found, falling back to startCall");
          const fallbackArgs = { ...callArgs };
          if (!fallbackArgs.receiverId) fallbackArgs.receiverId = currentUserDoc._id;
          await startCall(fallbackArgs);
        } else {
          throw error;
        }
      }
      onClose();
    } catch (error) {
      console.error(`Failed to start ${type} call:`, error);
    }
  };

  if (!isOpen || !conversation) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-0 md:p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-md"
          />
          <motion.div 
            initial={{ x: "100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 30, stiffness: 300 }}
            className="glass bg-[color:var(--sidebar-bg)] w-full max-w-md h-full md:h-[90vh] md:rounded-[2.5rem] shadow-2xl overflow-hidden border border-[color:var(--border-color)] z-[70] flex flex-col absolute right-0 md:right-4"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-6 border-b border-[color:var(--border-color)] bg-[color:var(--header-bg)]/50 flex items-center justify-between">
               <h2 className="text-xl font-black text-[color:var(--text-primary)] tracking-tight">
                {isAddingParticipants ? "Add Participants" : "Group Info"}
               </h2>
               <button 
                onClick={() => isAddingParticipants ? setIsAddingParticipants(false) : onClose()} 
                className="p-2 text-[color:var(--text-secondary)] hover:text-red-500 transition-colors"
               >
                  {isAddingParticipants ? <Check size={24} className="text-green-500" onClick={handleAddParticipants} /> : <X size={24} />}
               </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar">
               {isAddingParticipants ? (
                 <div className="p-0 animate-fadeIn">
                    <div className="p-4">
                      <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[color:var(--text-secondary)] group-focus-within:text-blue-500 transition-colors" size={18} />
                        <input
                          type="text"
                          placeholder="Search friends..."
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          className="w-full bg-[color:var(--input-bg)] border border-[color:var(--border-color)] rounded-2xl py-3 pl-12 pr-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all"
                        />
                      </div>
                    </div>
                    <div className="divide-y divide-[color:var(--border-color)]/20">
                      {availableFriends?.map((friend: any) => (
                        <div 
                          key={friend._id} 
                          onClick={() => {
                            const next = new Set(selectedIds);
                            if (next.has(friend._id)) next.delete(friend._id);
                            else next.add(friend._id);
                            setSelectedIds(next);
                          }}
                          className="flex items-center gap-4 px-6 py-4 hover:bg-[color:var(--item-hover-bg)] transition-colors cursor-pointer group"
                        >
                          <div className="relative">
                            <img src={friend.image} className="w-11 h-11 rounded-2xl object-cover shadow-md group-hover:scale-105 transition-transform" />
                            {selectedIds.has(friend._id) && (
                              <div className="absolute -top-1 -right-1 w-5 h-5 bg-blue-600 rounded-full flex items-center justify-center border-2 border-[color:var(--sidebar-bg)] scale-110 shadow-lg">
                                <Check size={12} className="text-white" strokeWidth={4} />
                              </div>
                            )}
                          </div>
                          <div className="flex-1">
                            <p className="font-bold text-[color:var(--text-primary)]">{friend.name}</p>
                            <p className="text-xs text-[color:var(--text-secondary)] line-clamp-1">{friend.about || "Sarreya User"}</p>
                          </div>
                        </div>
                      ))}
                      {availableFriends?.length === 0 && (
                        <div className="p-20 text-center opacity-40 italic">No friends found or all are already in group.</div>
                      )}
                    </div>
                 </div>
               ) : (
                 <>
                   {/* Profile Section */}
                   <div className="flex flex-col items-center py-10 px-6 text-center border-b border-[color:var(--border-color)]/30">
                      <div className="w-32 h-32 rounded-[3rem] bg-blue-100 flex items-center justify-center text-blue-600 mb-6 shadow-2xl ring-4 ring-blue-500/10 transition-transform hover:scale-105">
                         <Users size={64} />
                      </div>
                      
                      {isEditingName ? (
                        <div className="flex flex-col items-center gap-3 w-full max-w-[250px] animate-fadeIn">
                          <input
                            autoFocus
                            type="text"
                            value={nameValue}
                            onChange={(e) => setNameValue(e.target.value)}
                            className="w-full bg-[color:var(--input-bg)] border border-[color:var(--border-color)] rounded-xl py-2 px-4 text-center font-bold text-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all font-outfit"
                          />
                          <div className="flex gap-2">
                            <button onClick={() => setIsEditingName(false)} className="px-3 py-1 text-[10px] font-black uppercase text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] rounded-lg tracking-widest">Cancel</button>
                            <button onClick={handleSaveName} className="px-3 py-1 text-[10px] font-black uppercase bg-blue-600 text-white rounded-lg shadow-md tracking-widest">Save</button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 group/name-btn">
                          <h3 className="text-2xl font-black text-[color:var(--text-primary)] tracking-tight">{conversation.name || "Unnamed Group"}</h3>
                          <button 
                            onClick={() => setIsEditingName(true)}
                            className="p-1.5 text-[color:var(--text-secondary)] hover:text-blue-500 transition-all opacity-0 group-hover/name-btn:opacity-100"
                          >
                            <MoreVertical size={14} className="rotate-90" />
                          </button>
                        </div>
                      )}
                      
                      <p className="text-xs text-[color:var(--text-secondary)] font-bold uppercase tracking-widest opacity-60 mt-2">Group • {conversation.members.length} members</p>
                      
                      <div className="flex gap-4 mt-8">
                         <button className="flex flex-col items-center gap-2 group" onClick={onClose}>
                            <div className="w-12 h-12 rounded-2xl bg-[color:var(--input-bg)] flex items-center justify-center text-blue-500 group-hover:bg-blue-600 group-hover:text-white transition-all shadow-md">
                               <MessageCircle size={20} />
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-[color:var(--text-secondary)]">Message</span>
                         </button>
                         <button className="flex flex-col items-center gap-2 group" onClick={() => handleCall('voice')}>
                            <div className="w-12 h-12 rounded-2xl bg-[color:var(--input-bg)] flex items-center justify-center text-blue-500 group-hover:bg-green-500 group-hover:text-white transition-all shadow-md">
                               <Phone size={20} />
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-[color:var(--text-secondary)]">Audio</span>
                         </button>
                         <button className="flex flex-col items-center gap-2 group" onClick={() => handleCall('video')}>
                            <div className="w-12 h-12 rounded-2xl bg-[color:var(--input-bg)] flex items-center justify-center text-blue-500 group-hover:bg-blue-600 group-hover:text-white transition-all shadow-md">
                               <Video size={20} />
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-[color:var(--text-secondary)]">Video</span>
                         </button>
                      </div>
                   </div>

                   {/* Description Section */}
                   <div className="p-8 border-b border-[color:var(--border-color)]/30 group/desc relative">
                      <div className="flex items-center justify-between mb-3">
                         <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em]">Group Description</p>
                         {!isEditingDescription && (
                           <button 
                             onClick={() => {
                               setIsEditingDescription(true);
                               setDescriptionValue(conversation.description || "");
                             }}
                             className="p-1.5 text-[color:var(--text-secondary)] hover:text-blue-500 hover:bg-blue-500/10 rounded-lg transition-all opacity-0 group-hover/desc:opacity-100"
                           >
                             <MoreVertical size={14} className="rotate-90" />
                           </button>
                         )}
                      </div>
                      
                      {isEditingDescription ? (
                        <div className="space-y-4 animate-fadeIn">
                          <textarea
                            autoFocus
                            value={descriptionValue}
                            onChange={(e) => setDescriptionValue(e.target.value)}
                            placeholder="What's this group about?"
                            className="w-full bg-[color:var(--input-bg)] border border-[color:var(--border-color)] rounded-2xl p-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all min-h-[100px] resize-none"
                          />
                          <div className="flex gap-2 justify-end">
                            <button 
                              onClick={() => setIsEditingDescription(false)}
                              className="px-4 py-2 text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] rounded-xl text-[10px] font-black uppercase tracking-widest transition-all"
                            >
                              Cancel
                            </button>
                            <button 
                              onClick={handleSaveDescription}
                              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-lg shadow-blue-500/20"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-[color:var(--text-primary)] font-medium leading-relaxed italic opacity-80">
                           {conversation.description || "The group description is empty. Be the first to add one!"}
                        </p>
                      )}
                   </div>

                   {/* Members Section */}
                   <div className="p-0">
                      <div className="p-6 pb-2 flex items-center justify-between">
                         <p className="text-[10px] font-black text-blue-500 uppercase tracking-[0.2em]">{conversation.members.length} Participants</p>
                         <button 
                          onClick={() => setIsAddingParticipants(true)}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all shadow-lg active-scale"
                         >
                            <UserPlus size={14} />
                            Add
                         </button>
                      </div>
                      
                      <div className="divide-y divide-[color:var(--border-color)]/20">
                         {memberDetails?.map((member: any) => (
                            <div key={member._id} className="flex items-center gap-4 px-6 py-4 hover:bg-[color:var(--item-hover-bg)] transition-colors group cursor-pointer">
                               <img src={member.image || '/default-avatar.png'} className="w-11 h-11 rounded-2xl object-cover shadow-md group-hover:scale-105 transition-transform" alt={member.name} />
                               <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between">
                                     <p className="font-bold text-[color:var(--text-primary)] truncate">{member.name} {member._id.toString() === currentUserDoc?._id?.toString() && <span className="text-[10px] text-blue-500 ml-1 opacity-60">(You)</span>}</p>
                                     <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={(e) => { e.stopPropagation(); handleCall('voice', member._id); }} className="p-2 text-blue-500 hover:bg-blue-500/10 rounded-lg"><Phone size={14} /></button>
                                        <button onClick={(e) => { e.stopPropagation(); handleCall('video', member._id); }} className="p-2 text-blue-500 hover:bg-blue-500/10 rounded-lg"><Video size={14} /></button>
                                     </div>
                                  </div>
                                  <p className="text-xs text-[color:var(--text-secondary)] truncate">{member.about || "Sarreya User"}</p>
                               </div>
                            </div>
                         ))}
                         {!memberDetails && (
                            <div className="p-10 flex flex-col items-center gap-4 text-[color:var(--text-secondary)]">
                               <Users className="animate-pulse opacity-20" size={48} />
                               <p className="text-xs font-bold uppercase tracking-widest">Loading members...</p>
                            </div>
                         )}
                      </div>
                   </div>
                 </>
               )}
            </div>

            {/* Footer */}
            <div className="p-6 pt-2">
               {isAddingParticipants ? (
                 <button 
                  onClick={handleAddParticipants}
                  disabled={selectedIds.size === 0}
                  className="w-full py-4 bg-blue-600 disabled:bg-gray-400 text-white rounded-3xl transition-all font-black text-xs uppercase tracking-widest shadow-lg active-scale"
                 >
                  Add Selected ({selectedIds.size})
                 </button>
               ) : (
                 <button className="w-full flex items-center justify-center gap-3 py-4 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-3xl transition-all font-black text-xs uppercase tracking-widest shadow-lg group active-scale">
                    <LogOut size={18} className="group-hover:-translate-x-1 transition-transform" />
                    Exit Group
                 </button>
               )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
