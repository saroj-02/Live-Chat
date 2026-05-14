"use client";
import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useUser } from "@clerk/nextjs";
import { Id } from "@/convex/_generated/dataModel";
import { Send, MessageCircle, MoreVertical, Phone, Video, Check, Loader2, Users, Search, X } from "lucide-react";
import clsx from "clsx";
import { Skeleton, MessageSkeleton } from "./ui/Skeleton";
import { motion, AnimatePresence } from "framer-motion";
import { GroupInfoModal } from "./GroupInfoModal";

// Define TypeScript interfaces for our data models
interface Message {
  _id: Id<"messages">;
  conversationId: Id<"conversations">;
  sender: Id<"users">;
  content: string;
  isSystem?: boolean;
  createdAt: number;
}

interface User {
  _id: Id<"users">;
  clerkId: string;
  name: string;
  image: string;
  online: boolean;
}

interface Conversation {
  _id: Id<"conversations">;
  members: Id<"users">[];
  isGroup?: boolean;
  name?: string;
}

interface ChatAreaProps {
  conversationId: Id<"conversations"> | null;
}

// Main ChatArea Component
export function ChatArea({ conversationId }: ChatAreaProps) {
  const { user: currentUser } = useUser();
  const [messageText, setMessageText] = useState("");

  const currentUserDoc = useQuery(api.users.getUserByClerkId, { 
    clerkId: currentUser?.id || "" 
  }) as User | null;

  const messages = useQuery(api.messages.getMessages, conversationId ? { conversationId } : "skip") as Message[] | undefined;
  const conversation = useQuery(api.conversations.getConversationById, conversationId ? { conversationId } : "skip") as Conversation | null;
  const allUsers = useQuery(api.users.getUsers) as User[] | undefined;

  const sendMessage = useMutation(api.messages.sendMessage);
  const startCall = useMutation(api.calls.startCall);
  const initiateCall = useMutation(api.calls.initiateCall);
  const [isSending, setIsSending] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Determine the other user in the conversation (for private chats)
  const otherUser = useMemo(() => {
    if (!conversation || !currentUserDoc || !allUsers || conversation.isGroup) return null;
    const otherMemberId = conversation.members.find(id => id.toString() !== currentUserDoc._id.toString());
    return allUsers.find(u => u._id.toString() === otherMemberId?.toString()) || null;
  }, [conversation, currentUserDoc, allUsers]);

  const handleSendMessage = async () => {
    if (!messageText.trim() || !currentUserDoc || !conversationId) return;
    try {
      setIsSending(true);
      await sendMessage({
        conversationId,
        content: messageText.trim(),
        clerkId: currentUserDoc.clerkId,
      });
      setMessageText("");
      setJustSent(true);
      setTimeout(() => setJustSent(false), 2000);
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsSending(false);
    }
  };

  const handleStartCall = async (type: 'voice' | 'video') => {
    if (!otherUser || !currentUserDoc) return;
    try {
      const callArgs: any = {
        conversationId: conversation?._id,
        type,
        clerkId: currentUserDoc.clerkId || currentUser?.id,
      };

      if (!conversation?.isGroup) {
        callArgs.receiverId = otherUser?._id;
      }
      
      // Smart Polyfill: try new, fallback to old if sync delayed
      try {
        await initiateCall(callArgs);
      } catch (error: any) {
        if (error.message?.includes("Could not find public function")) {
          console.warn("initiateCall not found, falling back to startCall");
          const fallbackArgs = { ...callArgs };
          if (!fallbackArgs.receiverId && !conversation?.isGroup) fallbackArgs.receiverId = otherUser?._id;
          await startCall(fallbackArgs);
        } else {
          throw error;
        }
      }
      console.log(`Starting ${type} call with ${otherUser.name}`);
    } catch (error) {
      console.error("Failed to start call:", error);
    }
  };
  const filteredMessages = messages?.filter(msg => 
    msg.content.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const groupedMessages = filteredMessages ? groupMessagesByDate(filteredMessages) : [];
  const isLoading = messages === undefined || !conversation || !currentUserDoc;

  return (
    <main className="flex-1 flex flex-col h-full bg-[color:var(--chat-bg)] relative overflow-hidden">
      <ChatHeader 
        user={otherUser} 
        conversation={conversation} 
        onStartCall={handleStartCall}
        onShowInfo={() => setIsInfoOpen(true)} 
        isLoading={isLoading}
        isSearchOpen={isSearchOpen}
        setIsSearchOpen={setIsSearchOpen}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
      />
      <MessageList 
        groupedMessages={groupedMessages} 
        currentUserDoc={currentUserDoc}
        otherUser={otherUser}
        conversation={conversation}
        allUsers={allUsers}
        isLoading={isLoading}
        searchQuery={searchQuery}
        hasMounted={hasMounted}
      />
      {!isLoading && (
        <MessageInput 
          value={messageText}
          onChange={setMessageText}
          onSend={handleSendMessage}
          isSending={isSending}
          justSent={justSent}
        />
      )}
      <GroupInfoModal 
        isOpen={isInfoOpen}
        onClose={() => setIsInfoOpen(false)}
        conversation={conversation}
      />
    </main>
  );
}

// Sub-components

// Chat Header
const ChatHeader = ({ 
  user, 
  conversation, 
  onStartCall, 
  onShowInfo, 
  isLoading,
  isSearchOpen,
  setIsSearchOpen,
  searchQuery,
  setSearchQuery
}: { 
  user: User | null, 
  conversation: Conversation | null, 
  onStartCall: (type: 'voice' | 'video') => void, 
  onShowInfo: () => void, 
  isLoading?: boolean,
  isSearchOpen: boolean,
  setIsSearchOpen: (val: boolean) => void,
  searchQuery: string,
  setSearchQuery: (val: string) => void
}) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  if (isLoading || !conversation) {
    return (
      <div className="p-4 border-b border-[color:var(--border-color)] bg-[color:var(--header-bg)]/80 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Skeleton className="w-12 h-12 rounded-2xl" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-32 rounded-full" />
            <Skeleton className="h-2 w-20 rounded-full opacity-50" />
          </div>
        </div>
      </div>
    );
  }

  const menuItems = [
    { label: 'Info', onClick: () => console.log('Info') },
    { label: 'Select messages', onClick: () => console.log('Select messages') },
    { label: 'Mute notifications', onClick: () => console.log('Mute') },
    { label: 'Clear messages', onClick: () => console.log('Clear') },
    { label: 'Exit group', onClick: () => console.log('Exit'), variant: 'danger', groupOnly: true },
    { label: 'Delete chat', onClick: () => console.log('Delete'), variant: 'danger' },
  ];

  return (
    <div className="p-4 border-b border-[color:var(--border-color)] bg-[color:var(--header-bg)]/80 backdrop-blur-md flex items-center justify-between shadow-sm relative z-40 sticky top-0">
      <div className="flex items-center gap-4 cursor-pointer group" onClick={onShowInfo}>
        <div className="relative">
          {conversation.isGroup ? (
            <div className="w-12 h-12 rounded-2xl bg-blue-100 flex items-center justify-center text-blue-600 shadow-md transition-transform group-hover:rotate-3">
              <Users size={24} />
            </div>
          ) : (
            <div className="relative">
              <img 
                src={user?.image || '/default-avatar.png'} 
                className="w-12 h-12 rounded-2xl object-cover shadow-md transition-transform group-hover:scale-105" 
                alt={user?.name || 'User'} 
              />
              {user?.online && (
                <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-green-500 border-2 border-[color:var(--header-bg)] rounded-full shadow-sm animate-pulse"></span>
              )}
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-base font-bold text-[color:var(--text-primary)] truncate tracking-tight group-hover:text-blue-500 transition-colors">
            {conversation.isGroup ? conversation.name : (user?.name || 'User')}
          </h2>
          <p className="text-[10px] text-[color:var(--text-secondary)] font-bold uppercase tracking-widest flex items-center gap-1">
            {conversation.isGroup 
              ? <><span className="w-1.5 h-1.5 bg-blue-500 rounded-full"></span> {conversation.members.length} members</>
              : (user?.online ? <><span className="w-1.5 h-1.5 bg-green-500 rounded-full"></span> Online</> : <><span className="w-1.5 h-1.5 bg-gray-400 rounded-full"></span> Offline</>)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button 
          onClick={() => setIsSearchOpen(!isSearchOpen)}
          className={`p-2.5 rounded-xl transition-all active-scale shadow-sm border border-transparent hover:border-[color:var(--border-color)] ${isSearchOpen ? 'bg-blue-600 text-white' : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-blue-500'}`}
        >
          <Search size={20} />
        </button>
        <button 
          onClick={() => onStartCall('voice')}
          className="p-2.5 rounded-xl text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-blue-500 transition-all active-scale hover-lift shadow-sm border border-transparent hover:border-[color:var(--border-color)]"
        >
          <Phone size={20} />
        </button>
        <button 
          onClick={() => onStartCall('video')}
          className="p-2.5 rounded-xl text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-blue-500 transition-all active-scale hover-lift shadow-sm border border-transparent hover:border-[color:var(--border-color)]"
        >
          <Video size={20} />
        </button>
        <div className="relative">
          <button 
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className={`p-2.5 rounded-xl transition-all active-scale shadow-sm border border-transparent hover:border-[color:var(--border-color)] ${isMenuOpen ? 'bg-blue-600 text-white' : 'text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-blue-500'}`}
          >
            <MoreVertical size={20} />
          </button>

          {isMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setIsMenuOpen(false)}></div>
              <div className="absolute right-0 mt-3 w-60 glass border border-[color:var(--border-color)] rounded-2xl shadow-2xl py-2 z-50 animate-scaleIn origin-top-right overflow-hidden">
                {menuItems.filter(item => !item.groupOnly || conversation.isGroup).map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => { item.onClick(); setIsMenuOpen(false); }}
                    className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-blue-500/10 ${
                      item.variant === 'danger' ? 'text-red-500 font-bold' : 'text-[color:var(--text-primary)] font-medium'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
      
      {/* Search Bar Overlay */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="absolute top-full left-0 right-0 bg-[color:var(--header-bg)]/95 backdrop-blur-md border-b border-[color:var(--border-color)] px-6 py-4 z-30 shadow-xl"
          >
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[color:var(--text-secondary)]" />
              <input
                type="text"
                placeholder="Search in conversation..."
                className="w-full pl-11 pr-12 py-3 bg-[color:var(--input-bg)]/50 border border-[color:var(--border-color)] rounded-xl outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all font-medium text-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery("")}
                  className="absolute right-4 top-1/2 -translate-y-1/2 p-1 hover:bg-red-500/10 rounded-lg text-[color:var(--text-secondary)] hover:text-red-500 transition-colors"
                >
                  <X size={16} />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// Message List
const MessageList = ({ groupedMessages, currentUserDoc, otherUser, conversation, allUsers, isLoading, searchQuery, hasMounted }: any) => {
  return (
    <div className="flex-1 overflow-y-auto p-6 custom-scrollbar relative flex flex-col-reverse" style={{ overflowAnchor: 'auto' }}>
      <div className="flex flex-col-reverse min-h-full">
        {isLoading ? (
          <div className="space-y-8 overflow-hidden animate-pulse flex flex-col-reverse">
            <MessageSkeleton isMe />
            <MessageSkeleton />
            <MessageSkeleton isMe />
            <MessageSkeleton />
          </div>
        ) : groupedMessages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[400px]">
            {searchQuery ? (
              <div className="flex flex-col items-center gap-4 text-center">
                <div className="w-16 h-16 bg-[color:var(--input-bg)] rounded-full flex items-center justify-center mb-2">
                  <Search className="w-8 h-8 text-[color:var(--text-secondary)] opacity-20" />
                </div>
                <h3 className="text-lg font-semibold text-[color:var(--text-primary)]">No messages found</h3>
                <p className="text-sm text-[color:var(--text-secondary)] max-w-xs px-4">
                  We couldn't find any messages that match your search query for "{searchQuery}".
                </p>
              </div>
            ) : (
              <InitialMessagePrompt user={otherUser} conversation={conversation} />
            )}
          </div>
        ) : (
          <div className="flex flex-col-reverse gap-6">
            {groupedMessages.map((group: any) => (
              <div key={group.date} className="flex flex-col-reverse">
                <div className="flex flex-col-reverse gap-4 mt-4">
                  {group.messages.map((msg: Message) => {
                    const isMe = msg.sender.toString() === currentUserDoc?._id.toString();
                    const sender = isMe ? currentUserDoc : allUsers?.find((u: any) => u._id.toString() === msg.sender.toString());
                    return (
                      <MessageItem 
                        key={msg._id} 
                        message={msg} 
                        isMe={isMe}
                        user={sender}
                        isGroup={conversation?.isGroup}
                        hasMounted={hasMounted}
                      />
                    );
                  })}
                </div>
                <DateSeparator date={group.date} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// Date Separator
const DateSeparator = ({ date }: { date: string }) => (
  <div className="flex items-center justify-center my-4">
    <div className="bg-[color:var(--header-bg)] px-3 py-1 rounded-full text-xs text-[color:var(--text-secondary)] font-medium">
      {new Date(date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
    </div>
  </div>
);

// Individual Message Item
const MessageItem = ({ message, isMe, user, isGroup, hasMounted }: { message: Message, isMe: boolean, user: User, isGroup?: boolean, hasMounted: boolean }) => {
  if (message.isSystem) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-center my-2 px-4"
      >
        <div className="bg-[color:var(--input-bg)]/40 backdrop-blur-sm px-4 py-1.5 rounded-full border border-[color:var(--border-color)]/30">
          <p className="text-[10px] font-black text-[color:var(--text-secondary)] uppercase tracking-[0.15em] text-center">
            {message.content}
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div 
      layout
      initial={{ opacity: 0, scale: 0.9, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: "spring", damping: 20, stiffness: 300 }}
      className={clsx("flex items-end gap-3", { "flex-row-reverse": isMe })}
    >
      {!isMe && (
        <img 
          src={user?.image || '/default-avatar.png'} 
          className="w-8 h-8 rounded-xl object-cover shadow-sm mb-1 ring-2 ring-[color:var(--border-color)]" 
          alt={user?.name} 
        />
      )}
      <div className={clsx("max-w-[75%] flex flex-col mb-1", { "items-end": isMe, "items-start": !isMe })}>
        {!isMe && isGroup && <span className="text-[10px] font-black text-blue-500 mb-1 ml-2 uppercase tracking-tight">{user?.name || 'Unknown'}</span>}
        <div className={clsx("px-4 py-3 rounded-2xl shadow-md transition-all hover:shadow-lg", {
          "bg-[image:var(--message-self-bg)] text-[color:var(--message-self-text)] rounded-br-none": isMe,
          "bg-[color:var(--message-other-bg)] text-[color:var(--message-other-text)] border border-[color:var(--border-color)] rounded-bl-none": !isMe,
        })}>
          <p className="text-sm font-medium leading-relaxed whitespace-pre-wrap">{message.content}</p>
        </div>
        <p className={clsx("text-[9px] font-bold uppercase tracking-widest text-[color:var(--text-secondary)] mt-1.5 px-1 opacity-70", { "text-right": isMe })}>
          {hasMounted ? formatTimestamp(message.createdAt) : ''}
        </p>
      </div>
      {isMe && (
        <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mb-3 shadow-[0_0_8px_rgba(59,130,246,0.5)]"></div>
      )}
    </motion.div>
  );
};

// Message Input Area
const MessageInput = ({ value, onChange, onSend, isSending, justSent }: { value: string, onChange: (v: string) => void, onSend: () => void, isSending?: boolean, justSent?: boolean }) => {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className="p-6 bg-transparent border-t border-[color:var(--border-color)]/50">
      <div className="flex items-center gap-3 glass rounded-2xl p-2 pr-3 shadow-xl border border-[color:var(--border-color)] group focus-within:ring-2 focus-within:ring-blue-500/20 transition-all">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a message..."
          rows={1}
          disabled={isSending}
          className="flex-1 bg-transparent text-[color:var(--text-primary)] placeholder-[color:var(--text-secondary)] focus:outline-none resize-none max-h-32 py-3 px-4 disabled:opacity-50 font-medium text-sm"
        />
        <button
          onClick={onSend}
          disabled={!value.trim() || isSending}
          className={`p-3.5 rounded-xl transition-all shadow-lg active-scale ${
            isSending ? 'bg-blue-600/50 cursor-wait' : 
            justSent ? 'bg-green-500' : 
            'bg-blue-600 hover:bg-blue-700 hover:shadow-blue-500/30'
          } text-white disabled:bg-gray-400 disabled:shadow-none disabled:cursor-not-allowed`}
        >
          {isSending ? (
            <Loader2 size={20} className="animate-spin" />
          ) : justSent ? (
            <Check size={20} />
          ) : (
            <Send size={20} className="group-focus-within:translate-x-0.5 group-focus-within:-translate-y-0.5 transition-transform" />
          )}
        </button>
      </div>
    </div>
  );
};

// Empty state
const ChatEmptyState = () => (
  <div className="flex-1 flex items-center justify-center bg-[color:var(--chat-bg)] h-full relative overflow-hidden">
    <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.03)_0%,transparent_70%)] pointer-events-none"></div>
    <div className="text-center px-6 relative z-10 animate-slideUp">
      <div className="w-24 h-24 bg-blue-500/10 rounded-3xl flex items-center justify-center mx-auto mb-8 shadow-inner ring-1 ring-blue-500/20">
        <MessageCircle className="h-10 w-10 text-blue-600 animate-pulse" />
      </div>
      <h3 className="text-2xl font-black text-[color:var(--text-primary)] tracking-tight mb-3">Welcome to Sarreya Chat</h3>
      <p className="max-w-xs mx-auto text-sm text-[color:var(--text-secondary)] font-medium leading-relaxed">
        Select a conversation to start messaging. Your chats are synced across all your devices.
      </p>
      <div className="mt-8 flex items-center justify-center gap-2 text-[10px] font-bold text-blue-600/50 uppercase tracking-widest">
        <Check size={12} /> End-to-end encrypted
      </div>
    </div>
  </div>
);

// Loading state
const ChatLoading = () => (
  <div className="flex-1 flex flex-col bg-[color:var(--chat-bg)] h-full">
    {/* Skeleton Header */}
    <div className="p-4 border-b border-[color:var(--border-color)] bg-[color:var(--header-bg)]/80 flex items-center justify-between">
      <div className="flex items-center gap-4">
        <Skeleton className="w-12 h-12 rounded-2xl" />
        <div className="space-y-2">
          <Skeleton className="h-4 w-32 rounded-full" />
          <Skeleton className="h-2 w-20 rounded-full opacity-50" />
        </div>
      </div>
    </div>
    {/* Skeleton Messages */}
    <div className="flex-1 p-6 space-y-8 overflow-hidden">
      <MessageSkeleton />
      <MessageSkeleton isMe />
      <MessageSkeleton />
      <MessageSkeleton isMe />
    </div>
  </div>
);

// Initial Message Prompt
const InitialMessagePrompt = ({ user, conversation }: { user: User | null, conversation: Conversation }) => (
  <div className="flex-1 flex items-center justify-center h-full">
    <div className="text-center p-8 max-w-sm">
      {conversation.isGroup ? (
        <div className="w-20 h-20 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 mx-auto mb-4 shadow-lg">
          <Users size={32} />
        </div>
      ) : (
        <img src={user?.image || '/default-avatar.png'} className="w-20 h-20 rounded-full mx-auto mb-4 border-4 border-blue-500/20 shadow-lg object-cover" alt={user?.name} />
      )}
      <h3 className="text-lg font-bold text-[color:var(--text-primary)]">
        {conversation.isGroup ? `Welcome to ${conversation.name}` : `Chat with ${user?.name}`}
      </h3>
      <p className="mt-2 text-sm text-[color:var(--text-secondary)]">
        {conversation.isGroup 
          ? "This is the start of your group conversation. Send a message to say hi!" 
          : "Send a message to start your conversation. All messages are encrypted."}
      </p>
    </div>
  </div>
);

// Utility functions
function formatTimestamp(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

function groupMessagesByDate(messages: Message[]): { date: string; messages: Message[] }[] {
  const groups: { [key: string]: Message[] } = {};
  messages.forEach((msg) => {
    const dateKey = new Date(msg.createdAt).toDateString();
    if (!groups[dateKey]) {
      groups[dateKey] = [];
    }
    // With flex-col-reverse, we keep newest-first in the arrays
    groups[dateKey].unshift(msg); 
  });
  return Object.entries(groups)
    .map(([date, messages]) => ({ date, messages }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
