"use client"

import React, { useState } from 'react';
import { useUser, SignOutButton } from '@clerk/nextjs';
import { useQuery, useMutation } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Id } from '@/convex/_generated/dataModel';
import { LogOut, Users, UserCheck, UserPlus, Search, Loader2, Plus, MessageCircle, MoreVertical, PhoneIncoming, PhoneOutgoing, PhoneMissed, Video, Phone, PlusCircle } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';
import { SettingsModal } from './SettingsModal';
import { CreateGroupModal } from './CreateGroupModal';
import { Skeleton, ChatListItemSkeleton } from './ui/Skeleton';
import { motion, AnimatePresence } from 'framer-motion';

interface User {
  _id: Id<"users">;
  clerkId: string;
  name: string;
  image: string;
  online: boolean;
}

interface SidebarProps {
  onSelectConversation: (id: Id<"conversations"> | null) => void;
  selectedConversationId: Id<"conversations"> | null;
  onOpenSettings: () => void;
}

type TabType = 'chats' | 'requests' | 'groups' | 'calls' | 'find';
function SidebarSkeleton() {
  return (
    <div className="w-full flex-1 flex flex-col p-4 space-y-4 overflow-hidden">
      {[...Array(8)].map((_, i) => (
        <ChatListItemSkeleton key={`skeleton-${i}`} />
      ))}
    </div>
  );
}

const CallsView = ({ calls, onCall, onSelectChat }: { calls: any[] | undefined, onCall: (userId?: Id<"users">, type?: 'voice' | 'video', conversationId?: Id<"conversations">) => void, onSelectChat: (userId: Id<"users">) => void }) => {
  if (!calls) return (
    <div className="flex flex-col items-center justify-center p-8 text-center h-full gap-4">
      <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
    </div>
  );

  if (calls.length === 0) return (
    <div className="flex flex-col items-center justify-center p-8 text-center h-full gap-4">
      <div className="w-16 h-16 bg-[color:var(--input-bg)] rounded-full flex items-center justify-center">
        <Phone className="w-8 h-8 text-[color:var(--text-secondary)] opacity-20" />
      </div>
      <div>
        <h3 className="text-lg font-semibold text-[color:var(--text-primary)]">No call history</h3>
        <p className="text-sm text-[color:var(--text-secondary)] mt-1 max-w-[200px]">
          Call history will appear here once you start or receive a call.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col h-full overflow-y-auto custom-scrollbar">
      {calls.map((call) => {
        const isGroupCall = !!call.conversation?.isGroup;
        const displayName = isGroupCall ? call.conversation.name : (call.otherUser?.name || 'Unknown User');
        const displayImage = isGroupCall ? null : call.otherUser?.image;

        return (
          <div 
            key={call._id} 
            onClick={() => call.otherUser && !isGroupCall && onSelectChat(call.otherUser._id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                if (call.otherUser && !isGroupCall) onSelectChat(call.otherUser._id);
              }
            }}
            role="button"
            tabIndex={0}
            className="p-4 border-b border-[color:var(--border-color)] hover:bg-[color:var(--item-hover-bg)] transition-colors group cursor-pointer outline-none focus:bg-[color:var(--item-hover-bg)]"
          >
            <div className="flex items-center gap-4">
              <div className="relative">
                {isGroupCall ? (
                  <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shadow-md">
                    <Users size={24} />
                  </div>
                ) : (
                  <img 
                    src={displayImage || '/default-avatar.png'} 
                    alt={displayName} 
                    className="w-12 h-12 rounded-full object-cover shadow-md"
                  />
                )}
                <div className="absolute -bottom-1 -right-1 p-1 bg-[color:var(--sidebar-bg)] rounded-full shadow-sm ring-1 ring-[color:var(--border-color)]">
                  {call.isIncoming ? (
                    call.status === 'missed' || call.status === 'rejected' ? (
                      <PhoneMissed size={12} className="text-red-500" />
                    ) : (
                      <PhoneIncoming size={12} className="text-green-500" />
                    )
                  ) : (
                    <PhoneOutgoing size={12} className="text-blue-500" />
                  )}
                </div>
              </div>
              
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-0.5">
                  <p className="font-semibold text-[color:var(--text-primary)] truncate">
                    {displayName}
                  </p>
                  <p className="text-[10px] text-[color:var(--text-secondary)] font-medium">
                    {new Date(call.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold uppercase tracking-widest ${
                      call.status === 'missed' || call.status === 'rejected' ? 'text-red-400' : 'text-[color:var(--text-secondary)]'
                    }`}>
                      {call.type} • {call.status}
                    </span>
                    {isGroupCall && call.caller && (
                      <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest bg-blue-500/10 px-2 py-0.5 rounded-md">
                        By {call.caller.name}
                      </span>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button 
                      onClick={(e) => { 
                        e.stopPropagation(); 
                        onCall(call.otherUser?._id, 'voice', call.conversation?._id); 
                      }}
                      className="p-1.5 text-blue-500 hover:bg-blue-500/10 rounded-lg transition-all"
                      aria-label="Start voice call"
                    >
                      <Phone size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export function Sidebar({ onSelectConversation, selectedConversationId, onOpenSettings }: SidebarProps) {
  const { user: currentUser, isLoaded } = useUser();
  const [activeTab, setActiveTab] = useState<TabType>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [pendingRequests, setPendingRequests] = useState<Set<string>>(new Set());
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestSuccess, setRequestSuccess] = useState<string | null>(null);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [hasMounted, setHasMounted] = useState(false);

  React.useEffect(() => {
    setHasMounted(true);
  }, []);

  // ---- Convex queries (real-time, authenticated) ----
  // getUsers already excludes self via JWT on the server.
  // Client-side filter (by clerkId) is an extra safety net for JWT race on first load.
  const usersForFind = useQuery(api.users.getUsers);
  const currentUserDoc = useQuery(api.users.getUserByClerkId, currentUser ? { clerkId: currentUser.id } : "skip");

  const pendingRequestsList = useQuery(
    api.friendRequests.getPendingRequests,
    currentUser ? { clerkId: currentUser.id } : 'skip'
  );
  const sentRequestsList = useQuery(
    api.friendRequests.getSentRequests,
    currentUser ? { clerkId: currentUser.id } : 'skip'
  );
  const friendsList = useQuery(api.friendRequests.getFriends, currentUser ? { clerkId: currentUser.id } : 'skip');
  const conversationsList = useQuery(
    api.conversations.getMyConversations,
    currentUser ? { clerkId: currentUser.id } : 'skip'
  );
  const callHistory = useQuery(api.calls.getCallHistory, currentUser ? { clerkId: currentUser.id } : 'skip');

  const acceptRequest = useMutation(api.friendRequests.acceptFriendRequest);
  const rejectRequest = useMutation(api.friendRequests.rejectFriendRequest);
  const sendFriendRequest = useMutation(api.friendRequests.sendFriendRequestByClerkId);
  const startConversation = useMutation(api.conversations.getOrCreateConversation);
  const initiateCall = useMutation(api.calls.initiateCall);

  // ---- Derived data ----
  const usersWithMetadata = (usersForFind || []).map((user) => {
    // Determine friendship status locally using existing synced queries
    let friendshipStatus: "none" | "pending" | "accepted" = "none";
    let isSender = false;
    let requestId: any = undefined;

    // Check if friends
    const isFriend = (friendsList || []).some((f: any) => (f._id === user._id) || (f.clerkId === user.clerkId));
    if (isFriend) {
      friendshipStatus = "accepted";
    } else {
      // Check if sent request
      const sentReq = (sentRequestsList || []).find((req: any) => 
        (req.receiver === user._id) || (req.receiverDetails?.clerkId === user.clerkId)
      );
      if (sentReq) {
        friendshipStatus = "pending";
        isSender = true;
        requestId = sentReq._id;
      } else {
        // Check if received request
        const receivedReq = (pendingRequestsList || []).find((req: any) => 
          (req.sender === user._id) || (req.senderDetails?.clerkId === user.clerkId)
        );
        if (receivedReq) {
          friendshipStatus = "pending";
          isSender = false;
          requestId = receivedReq._id;
        }
      }
    }

    return {
      ...user,
      friendshipStatus,
      isSender,
      requestId,
    };
  });

  const filteredUsers = usersWithMetadata.filter((user) => {
    return (user.name || '').toLowerCase().includes((searchQuery || '').toLowerCase());
  });

  const filteredConversations = (conversationsList || []).filter((conv: any) => {
    const nameToSearch = conv.isGroup ? conv.name : conv.otherUser?.name;
    return (nameToSearch || '').toLowerCase().includes(chatSearchQuery.toLowerCase());
  });

  // ---- Handlers ----
  const handleSendRequest = async (targetUser: User) => {
    setRequestError(null);
    setRequestSuccess(null);
    try {
      if (!currentUser) {
        setRequestError('You must be logged in to send requests.');
        return;
      }
      const result = await sendFriendRequest({
        clerkId: targetUser.clerkId,
        receiverName: targetUser.name,
        receiverImage: targetUser.image,
        senderClerkId: currentUser.id, // Always pass as auth fallback
      });

      if (!result.success) {
        // Silently treat "already sent" and "already friends" as non-errors (just mark as sent)
        if (
          result.message === 'Friend request already sent' ||
          result.message === 'You are already friends with this user'
        ) {
          setPendingRequests((prev) => new Set([...prev, targetUser.clerkId]));
          return;
        }
        setRequestError(result.message || 'Failed to send request. Please try again.');
        return;
      }

      setPendingRequests((prev) => new Set([...prev, targetUser.clerkId]));
      setRequestSuccess(`Friend request sent to ${targetUser.name}!`);
      setTimeout(() => setRequestSuccess(null), 3000);
    } catch (error: any) {
      console.error('Request error:', error);
      setRequestError(error.message || 'Failed to send request. Please try again.');
    }
  };

  const handleStartChat = async (friendId: Id<'users'>) => {
    try {
      if (!currentUser) return;
      const conversationId = await startConversation({ 
        otherUserId: friendId,
        clerkId: currentUser.id 
      });
      onSelectConversation(conversationId);
    } catch (error: any) {
      console.error('Failed to start conversation:', error);
      setRequestError(error.message || 'Failed to start chat. Make sure you are friends.');
    }
  };

  const handleStartCall = async (receiverId?: Id<"users">, type: 'voice' | 'video' = 'voice', conversationId?: Id<"conversations">) => {
    try {
      if (!currentUserDoc) return;
      
      const callArgs: any = {
        type,
        clerkId: currentUser?.id || "",
      };
      
      if (receiverId) callArgs.receiverId = receiverId;
      if (conversationId) callArgs.conversationId = conversationId;

      await initiateCall(callArgs);
    } catch (error) {
      console.error("Failed to start call:", error);
    }
  };

  const handleAccept = async (requestId: Id<'friendRequests'>) => {
    try {
      if (!currentUser) return;
      await acceptRequest({ requestId, clerkId: currentUser.id });
    } catch (error: any) {
      console.error('Accept error:', error);
    }
  };

  const handleReject = async (requestId: Id<'friendRequests'>) => {
    try {
      if (!currentUser) return;
      await rejectRequest({ requestId, clerkId: currentUser.id });
    } catch (error: any) {
      console.error('Reject error:', error);
    }
  };

  if (!hasMounted || !isLoaded || !currentUser) {
    return <SidebarSkeleton />;
  }

  const pendingCount = pendingRequestsList?.length ?? 0;

  return (
    <aside className="w-[380px] bg-[color:var(--sidebar-bg)] flex flex-col h-full border-r border-[color:var(--border-color)] shadow-lg z-20">
      {/* Current User Header */}
      <div className="p-5 border-b border-[color:var(--border-color)] flex items-center justify-between bg-[color:var(--sidebar-bg)]/80 backdrop-blur-md sticky top-0 z-30">
        <div className="flex items-center gap-4">
          <div className="relative group cursor-pointer" onClick={onOpenSettings}>
            <img
              src={currentUser.imageUrl || '/default-avatar.png'}
              className="w-12 h-12 rounded-2xl object-cover ring-2 ring-[color:var(--border-color)] transition-all group-hover:ring-blue-500/50 shadow-md"
              alt={currentUser.fullName || 'User'}
            />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-2 border-[color:var(--sidebar-bg)] rounded-full shadow-sm animate-pulse"></span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-bold text-base text-[color:var(--text-primary)] truncate tracking-tight">{currentUser.fullName || 'User'}</p>
            <p className="text-[10px] text-green-500 font-bold uppercase tracking-widest flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span> Online
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center px-2 py-1 bg-blue-500/5 rounded-lg border border-blue-500/10 shadow-inner overflow-hidden group">
            <motion.span 
              initial={{ opacity: 0.8, y: 0 }}
              className="text-[13px] font-black italic tracking-[0.25em] select-none uppercase bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-400 bg-clip-text text-transparent relative transition-all"
            >
              Sarreya
              {/* Static Glow Layer */}
              <div 
                className="absolute inset-0 bg-blue-400/10 blur-xl -z-10"
              />
              <motion.div 
                animate={{ x: ["-150%", "250%"] }}
                transition={{ duration: 3.5, repeat: Infinity, ease: "linear", repeatDelay: 1.5 }}
                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent skew-x-12 pointer-events-none"
              />
            </motion.span>
          </div>
          <div className="flex items-center gap-1">
            <div className="relative">
              <button 
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="p-2.5 rounded-xl text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-[color:var(--text-primary)] transition-all active:scale-95 shadow-sm border border-transparent hover:border-[color:var(--border-color)]"
                aria-label="Toggle menu"
              >
                <MoreVertical className="h-5 w-5" />
              </button>
              {isMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsMenuOpen(false)} />
                  <div className="absolute right-0 mt-2 w-48 bg-[color:var(--sidebar-bg)] border border-[color:var(--border-color)] rounded-xl shadow-xl py-2 z-50">
                    <button 
                      onClick={() => { onOpenSettings(); setIsMenuOpen(false); }}
                      className="w-full text-left px-4 py-2 text-sm text-[color:var(--text-primary)] hover:bg-[color:var(--item-hover-bg)] flex items-center gap-2"
                    >
                      <MoreVertical size={16} /> Settings
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <CreateGroupModal 
        isOpen={isCreateGroupOpen}
        onClose={() => setIsCreateGroupOpen(false)}
        friends={friendsList}
        clerkId={currentUser.id}
        onGroupCreated={(convId) => onSelectConversation(convId)}
      />

      {/* Tab Navigation */}
      <div className="flex px-3 py-3 gap-1 bg-[color:var(--sidebar-bg)] border-b border-[color:var(--border-color)]">
        {(['chats', 'requests', 'groups', 'calls', 'find'] as TabType[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 flex flex-col items-center justify-center gap-1.5 py-2.5 rounded-xl transition-all duration-300 relative group ${
              activeTab === tab 
                ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30 active-scale' 
                : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-[color:var(--text-primary)] active-scale'
            }`}
            title={tab.charAt(0).toUpperCase() + tab.slice(1)}
          >
            {tab === 'chats' && <MessageCircle size={18} className="group-hover:scale-110 transition-transform" />}
            {tab === 'requests' && <UserPlus size={18} className="group-hover:scale-110 transition-transform" />}
            {tab === 'groups' && <Users size={18} className="group-hover:scale-110 transition-transform" />}
            {tab === 'calls' && <Phone size={18} className="group-hover:scale-110 transition-transform" />}
            {tab === 'find' && <Search size={18} className="group-hover:scale-110 transition-transform" />}
            
            <span className="text-[9px] font-black uppercase tracking-widest">{tab}</span>
            
            {tab === 'requests' && pendingCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-black text-white ring-2 ring-[color:var(--sidebar-bg)] shadow-md animate-bounce">
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab Content */}
        {/* World-Class Dynamic View Transitions */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="flex-1 overflow-y-auto px-4 pt-1 custom-scrollbar"
          >
            {/* Global Feedback banners */}
            <div className="px-1">
              {requestError && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  className="mb-4 p-3 bg-red-500/15 border border-red-500/40 rounded-xl text-red-400 text-sm font-medium flex items-start gap-2 overflow-hidden"
                >
                  <span className="shrink-0 mt-0.5">⚠️</span>
                  <span>{requestError}</span>
                </motion.div>
              )}
              {requestSuccess && (
                <motion.div 
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  className="mb-4 p-3 bg-green-500/15 border border-green-500/40 rounded-xl text-green-400 text-sm font-medium flex items-center gap-2 overflow-hidden"
                >
                  <span>✓</span>
                  <span>{requestSuccess}</span>
                </motion.div>
              )}
            </div>
        {/* ── CHATS TAB (Active Conversations) ── */}
        {activeTab === 'chats' && (
          <div className="flex flex-col h-full space-y-1">
            {/* Chat Search Bar */}
            <div className="px-1 mb-2">
              <div className="relative group">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[color:var(--text-secondary)] transition-colors group-focus-within:text-blue-500" />
                <input
                  type="text"
                  placeholder="Search chats..."
                  value={chatSearchQuery}
                  onChange={(e) => setChatSearchQuery(e.target.value)}
                  className="w-full pl-11 pr-10 py-3 rounded-2xl border border-[color:var(--border-color)] bg-[color:var(--input-bg)] text-[color:var(--text-primary)] placeholder-[color:var(--text-secondary)] focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all text-sm shadow-sm"
                />
                {chatSearchQuery && (
                  <button 
                    onClick={() => setChatSearchQuery('')}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] transition-colors"
                  >
                    <Plus className="w-4 h-4 rotate-45" />
                  </button>
                )}
              </div>
            </div>

            {conversationsList === undefined ? (
              <SidebarSkeleton />
            ) : conversationsList.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                <div className="w-16 h-16 bg-[color:var(--input-bg)] rounded-full flex items-center justify-center mb-4">
                  <MessageCircle className="w-8 h-8 text-[color:var(--text-secondary)] opacity-20" />
                </div>
                <h3 className="text-base font-semibold text-[color:var(--text-primary)]">No chats yet</h3>
                <p className="text-xs text-[color:var(--text-secondary)] mt-1">Start a conversation from the 'Find' tab or create a group.</p>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center px-6">
                <div className="w-16 h-16 bg-[color:var(--input-bg)] rounded-full flex items-center justify-center mb-4">
                  <Search className="w-8 h-8 text-[color:var(--text-secondary)] opacity-20" />
                </div>
                <h3 className="text-base font-semibold text-[color:var(--text-primary)]">No results found</h3>
                <p className="text-xs text-[color:var(--text-secondary)] mt-1">No chats match "{chatSearchQuery}"</p>
              </div>
            ) : (
              <div className="flex flex-col space-y-1">
                {filteredConversations.map((conv: any, idx: number) => {
                  const isGroup = conv.isGroup;
                  const otherUser = conv.otherUser;

                  return (
                    <motion.div
                      key={conv._id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      layout
                      onClick={() => {
                        if (conv.isVirtual) {
                          const friendId = conv.otherUser?._id;
                          if (friendId) handleStartChat(friendId);
                        } else {
                          onSelectConversation(conv._id);
                        }
                      }}
                      className={`flex items-center gap-4 p-4 rounded-2xl cursor-pointer transition-all active-scale group ${
                        selectedConversationId === conv._id 
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30' 
                          : 'hover:bg-[color:var(--item-hover-bg)] text-[color:var(--text-primary)]'
                      }`}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          if (conv.isVirtual) {
                            const friendId = conv.otherUser?._id;
                            if (friendId) handleStartChat(friendId);
                          } else {
                            onSelectConversation(conv._id);
                          }
                        }
                      }}
                    >
                      <div className="relative flex-shrink-0">
                        {isGroup ? (
                          <div className="w-12 h-12 rounded-2xl bg-blue-100 flex items-center justify-center text-blue-600 shadow-sm group-hover:rotate-3 transition-transform">
                            <Users size={24} />
                          </div>
                        ) : (
                          <div className="relative">
                            <img 
                              src={otherUser?.image || '/default-avatar.png'} 
                              className="w-12 h-12 rounded-2xl object-cover shadow-md group-hover:scale-105 transition-transform"
                              alt={otherUser?.name || 'User'}
                            />
                            {otherUser?.online && (
                              <span className={`absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-2 rounded-full shadow-sm animate-pulse ${
                                selectedConversationId === conv._id ? 'border-blue-600' : 'border-[color:var(--sidebar-bg)]'
                              }`}></span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <p className={`font-bold truncate tracking-tight ${selectedConversationId === conv._id ? 'text-white' : 'text-[color:var(--text-primary)]'}`}>
                            {isGroup ? conv.name : (otherUser?.name || 'Chat')}
                          </p>
                          {conv.lastMessageAt > 0 && hasMounted && (
                            <span className={`text-[10px] font-bold ${selectedConversationId === conv._id ? 'text-blue-100' : 'text-[color:var(--text-secondary)]'}`}>
                              {new Date(conv.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <p className={`text-xs truncate font-medium ${selectedConversationId === conv._id ? 'text-blue-100/80' : 'text-[color:var(--text-secondary)]'}`}>
                            {conv.lastMessage || (isGroup ? 'Group created' : 'Start chatting...')}
                          </p>
                        </div>
                      </div>
                      {conv.unreadCount > 0 && selectedConversationId !== conv._id && (
                        <div className="w-5 h-5 bg-blue-600 text-white rounded-full flex items-center justify-center text-[10px] font-black shadow-md animate-bounce">
                          {conv.unreadCount}
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── REQUESTS TAB ── */}
        {activeTab === 'requests' && (
          <div>
            <h3 className="font-semibold text-sm text-[color:var(--text-secondary)] uppercase tracking-wider mb-4 px-1">
              Friend Requests
            </h3>
            {pendingRequestsList === undefined ? (
              <div className="flex flex-col items-center justify-center py-12 text-[color:var(--text-secondary)]">
                <Loader2 className="h-8 w-8 animate-spin mb-4" />
                <p>Loading requests...</p>
              </div>
            ) : pendingRequestsList.length === 0 ? (
              <div className="text-center py-12 text-[color:var(--text-secondary)]">
                <UserCheck className="w-12 h-12 mx-auto mb-3 opacity-40" />
                <p className="font-medium mb-1">No pending requests</p>
                <p className="text-sm opacity-70">You're all caught up!</p>
              </div>
            ) : (
              <div className="space-y-2">
                  {pendingRequestsList.map((req: any, idx: number) => (
                    <motion.div
                      key={req._id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.1 }}
                      className="flex items-center justify-between p-3 rounded-xl bg-[color:var(--input-bg)] border border-[color:var(--border-color)]/50"
                    >
                      <div className="flex items-center gap-3 min-w-0 pr-2">
                        <img
                          src={req.senderDetails?.image || '/default-avatar.png'}
                          alt={req.senderDetails?.name || 'User'}
                          className="w-10 h-10 rounded-full object-cover ring-2 ring-[color:var(--border-color)] flex-shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm text-[color:var(--text-primary)] truncate">
                            {req.senderDetails?.name || 'Unknown User'}
                          </p>
                          <p className="text-xs text-[color:var(--text-secondary)]">Wants to be friends</p>
                        </div>
                      </div>
                      <div className="flex gap-2 flex-shrink-0">
                        <button
                          onClick={() => handleAccept(req._id)}
                          className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-all"
                        >
                          Accept
                        </button>
                        <button
                          onClick={() => handleReject(req._id)}
                          className="px-3 py-1.5 bg-[color:var(--input-bg)] hover:bg-red-600/20 hover:text-red-500 text-[color:var(--text-secondary)] text-xs font-semibold rounded-lg transition-all border border-[color:var(--border-color)]"
                        >
                          Decline
                        </button>
                      </div>
                    </motion.div>
                  ))}
              </div>
            )}
          </div>
        )}

        {/* ── CALLS TAB ── */}
        {activeTab === 'calls' && (
          <CallsView 
            calls={callHistory} 
            onCall={handleStartCall}
            onSelectChat={handleStartChat}
          />
        )}

        {/* ── GROUPS TAB ── */}
        {activeTab === 'groups' && (
          <div className="flex flex-col h-full space-y-4">
            <button 
              onClick={() => setIsCreateGroupOpen(true)}
              className="w-full flex items-center justify-center gap-3 p-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl transition-all shadow-lg shadow-blue-500/20 font-semibold group active:scale-95"
            >
              <div className="bg-white/20 p-1.5 rounded-lg group-hover:bg-white/30 transition-colors">
                <Plus size={18} />
              </div>
              New Group
            </button>

            <div className="flex flex-col space-y-1 overflow-y-auto custom-scrollbar flex-1">
              <h3 className="font-semibold text-xs text-[color:var(--text-secondary)] uppercase tracking-wider mb-2 px-1">
                Your Groups
              </h3>
              {conversationsList === undefined ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
                </div>
              ) : conversationsList.filter((c: any) => c.isGroup).length === 0 ? (
                <div className="text-center py-12 px-6">
                  <div className="w-16 h-16 bg-[color:var(--input-bg)] rounded-full flex items-center justify-center mx-auto mb-4">
                    <Users className="w-8 h-8 text-[color:var(--text-secondary)] opacity-20" />
                  </div>
                  <p className="text-[color:var(--text-secondary)] text-sm">No groups yet. Create one to start collaborating!</p>
                </div>
              ) : (
                <div className="flex flex-col space-y-1 overflow-y-auto custom-scrollbar flex-1">
                  {conversationsList.filter((c: any) => c.isGroup).map((conv: any, idx: number) => (
                    <motion.div
                      key={conv._id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.05 }}
                      onClick={() => onSelectConversation(conv._id)}
                      className={`flex items-center gap-3 p-3 rounded-2xl cursor-pointer transition-all ${
                        selectedConversationId === conv._id 
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20' 
                          : 'hover:bg-[color:var(--item-hover-bg)] text-[color:var(--text-primary)]'
                      }`}
                    >
                      <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 flex-shrink-0">
                        <Users size={24} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <p className={`font-semibold truncate ${selectedConversationId === conv._id ? 'text-white' : 'text-[color:var(--text-primary)]'}`}>
                            {conv.name}
                          </p>
                          {conv.lastMessageAt > 0 && (
                            <span className={`text-[10px] ${selectedConversationId === conv._id ? 'text-blue-100' : 'text-[color:var(--text-secondary)]'}`}>
                              {new Date(conv.lastMessageAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          )}
                        </div>
                        <p className={`text-xs truncate ${selectedConversationId === conv._id ? 'text-blue-100' : 'text-[color:var(--text-secondary)]'}`}>
                          {conv.lastMessage || 'Group created'}
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── FIND TAB ── */}
        {activeTab === 'find' && (
          <div className="flex flex-col h-full">
            {/* Search Input */}
            <div className="relative mb-4">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[color:var(--text-secondary)]" />
              <input
                type="text"
                placeholder="Search users by name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 rounded-xl border border-[color:var(--border-color)] bg-[color:var(--input-bg)] text-[color:var(--text-primary)] placeholder-[color:var(--text-secondary)] focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all text-sm"
              />
            </div>

            {/* Users list */}
            {usersForFind === undefined ? (
              <div className="flex flex-col items-center justify-center py-12 text-[color:var(--text-secondary)]">
                <Loader2 className="h-12 w-12 animate-spin mb-4" />
                <p>Loading users...</p>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="text-center py-12 text-[color:var(--text-secondary)]">
                <Users className="w-16 h-16 mx-auto mb-4 opacity-30" />
                <h3 className="text-base font-medium mb-1">
                  {searchQuery ? 'No users match your search' : 'No other users found'}
                </h3>
                <p className="text-sm opacity-60">
                  {searchQuery ? 'Try a different name' : 'Invite friends to join!'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 pb-4">
                {filteredUsers.map((user: any, idx: number) => (
                  <motion.div
                    key={user._id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: idx * 0.03 }}
                    className="group flex items-center p-3 rounded-xl hover:bg-[color:var(--item-hover-bg)] transition-colors border border-[color:var(--border-color)]/50 hover:border-blue-500/40"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="relative flex-shrink-0">
                        <img
                          src={user.image || '/default-avatar.png'}
                          alt={user.name}
                          className="w-11 h-11 rounded-full object-cover ring-2 ring-[color:var(--border-color)] group-hover:ring-blue-500/50"
                        />
                        <div
                          className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-[color:var(--sidebar-bg)] ${
                            user.online ? 'bg-green-500' : 'bg-gray-400'
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[color:var(--text-primary)] truncate">{user.name}</p>
                        <p className={`text-xs ${user.online ? 'text-green-500' : 'text-[color:var(--text-secondary)]'}`}>
                          {user.online ? '● Online' : '○ Offline'}
                        </p>
                      </div>
                    </div>

                    {user.friendshipStatus === "accepted" ? (
                      <div className="ml-2 px-3 py-2 bg-green-500/10 text-green-500 text-[10px] font-black uppercase tracking-widest rounded-xl flex items-center gap-1.5 border border-green-500/20 shadow-sm">
                        <UserCheck className="w-3.5 h-3.5" /> Friends
                      </div>
                    ) : (user.friendshipStatus === "pending" && (user.isSender || pendingRequests.has(user.clerkId))) ? (
                      <div className="ml-2 px-3 py-2 bg-[color:var(--input-bg)] text-[color:var(--text-secondary)] text-[10px] font-black uppercase tracking-widest rounded-xl flex items-center gap-1.5 border border-[color:var(--border-color)]">
                        <UserPlus className="w-3.5 h-3.5 animate-pulse" /> Sent
                      </div>
                    ) : (user.friendshipStatus === "pending" && !user.isSender) ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAccept(user.requestId);
                        }}
                        className="ml-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-blue-500/20 flex items-center gap-1.5 active:scale-95"
                      >
                        <UserCheck className="w-3.5 h-3.5" /> Accept
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSendRequest(user);
                        }}
                        className="ml-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-blue-500/20 flex items-center gap-1.5 active:scale-95 group-hover:shadow-blue-500/40"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    )}
                  </motion.div>
                ))}
              </div>
            )}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
    </aside>
  );
}
