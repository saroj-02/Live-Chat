"use client";
import React from "react";
import { useUser } from "@clerk/nextjs";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

import { Sidebar } from "@/components/Sidebar"
import { ChatArea } from "@/components/ChatArea"
import { ThemeProvider } from "@/components/ui/ThemeProvider"
import { ThemeToggle } from "@/components/ThemeToggle"
import { CallModal } from "@/components/CallModal"
import { SettingsModal } from "@/components/SettingsModal"
import { useQuery } from "convex/react"

export const dynamic = "force-dynamic";

function LandingContent() {
  const { user, isLoaded } = useUser();
  const router = useRouter();
  const [hasMounted, setHasMounted] = useState(false);
  
  const createUser = useMutation(api.users.createOrUpdateUser);
  const setOnline = useMutation(api.users.setUserOnline);
  const setOffline = useMutation(api.users.setUserOffline);
  const updateCallStatus = useMutation(api.calls.updateCallStatus);
  const activeCall = useQuery(api.calls.getActiveCall, { clerkId: user?.id || "" });
  const allUsers = useQuery(api.users.getUsers);
  const currentUserDoc = useQuery(api.users.getUserByClerkId, { clerkId: user?.id || "" });

  const [selectedConversationId, setSelectedConversationId] = useState<Id<"conversations"> | null>(null);

  // Track if we've initialized the user (to avoid re-calling on every render)
  const initialized = useRef(false);

  useEffect(() => {
    setHasMounted(true);
  }, []);

  // Redirect to sign-in if not authenticated
  useEffect(() => {
    if (hasMounted && isLoaded && !user) {
      router.push("/sign-in");
    }
  }, [hasMounted, isLoaded, user, router]);

  // Create/update user in Convex and manage online status
  useEffect(() => {
    if (!user || !hasMounted) return;
    if (initialized.current) return;
    initialized.current = true;

    // Register/update the user in Convex DB and mark them online
    createUser({
      clerkId: user.id,
      name: user.fullName || "User",
      image: user.imageUrl,
    });

    // Handle tab close / browser close → mark offline
    const handleOffline = () => {
      setOffline({ clerkId: user.id });
    };

    // Handle visibility change (tab switch, minimize)
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        setOffline({ clerkId: user.id });
      } else {
        setOnline({ clerkId: user.id });
      }
    };

    window.addEventListener("beforeunload", handleOffline);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("beforeunload", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [user, hasMounted, createUser, setOnline, setOffline]);

  // Loading state (server-side and initial client-side mount)
  if (!hasMounted || !isLoaded || !user) {
    return (
      <div className="h-screen flex items-center justify-center bg-[color:var(--chat-bg)] relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(59,130,246,0.05)_0%,transparent_70%)] pointer-events-none"></div>
        <div className="flex flex-col items-center gap-6 animate-pulse">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-blue-600/10 border-t-blue-600 rounded-2xl animate-spin shadow-xl"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
            </div>
          </div>
          <div className="text-center">
            <p className="text-lg font-black text-[color:var(--text-primary)] tracking-tighter uppercase">Sarreya Chat</p>
            <p className="text-[10px] font-bold text-[color:var(--text-secondary)] uppercase tracking-[0.3em] mt-1">Initializing Secure Session</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <MainLayout 
      selectedConversationId={selectedConversationId}
      setSelectedConversationId={setSelectedConversationId}
      activeCall={activeCall}
      allUsers={allUsers}
      user={user}
      currentUserDoc={currentUserDoc}
      updateCallStatus={updateCallStatus}
    />
  );
}

function MainLayout({ 
  selectedConversationId, 
  setSelectedConversationId, 
  activeCall, 
  allUsers, 
  user,
  currentUserDoc,
  updateCallStatus 
}: any) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const conversation = useQuery(api.conversations.getConversationById, 
    activeCall?.conversationId ? { conversationId: activeCall.conversationId } : "skip"
  );

  const otherUser = activeCall ? (
    activeCall.conversationId && !activeCall.receiverId && conversation
      ? { 
          name: conversation.name || "Group Call", 
          image: conversation.image || "https://images.unsplash.com/photo-1511632765486-a01980e01a18?q=80&w=200&auto=format&fit=crop", 
          isGroup: true 
        }
      : allUsers?.find((u: any) => 
          u._id.toString() === (activeCall.callerId.toString() === currentUserDoc?._id.toString()
            ? activeCall.receiverId?.toString() 
            : activeCall.callerId.toString())
        )
  ) : null;

  useEffect(() => {
    if (activeCall) {
      console.log(`[Page] Active Call Updated: ${activeCall._id} (Status: ${activeCall.status})`);
    } else {
      console.log("[Page] No active call");
    }
  }, [activeCall]);

  const manualClickRef = useRef<boolean>(false);

  const handleAccept = (isFromButton: boolean = false) => {
    const now = new Date().toISOString();
    
    if (isFromButton) {
      manualClickRef.current = true;
      console.log(`[Page] [${now}] handleAccept TRIGGERED BY PHYSICAL BUTTON CLICK`);
    } else {
      console.warn(`[Page] [${now}] handleAccept triggered WITHOUT explicit flag. Investigating...`);
      console.trace("[Page] handleAccept TRACE to find the driver:");
    }
    
    if (!activeCall) {
      console.error(`[Page] [${now}] handleAccept ABORTED: No active call found.`);
      return;
    }
    
    if (!manualClickRef.current && !isFromButton) {
      console.error(`[Page] [${now}] handleAccept BLOCKED: No physical interaction detected. Preventing auto-acceptance.`);
      return;
    }

    // Defensive Guard: Only the recipient should be able to trigger handleAccept
    const isCaller = activeCall.callerId.toString() === currentUserDoc?._id?.toString();
    if (isCaller) {
      console.warn(`[Page] [${now}] handleAccept BLOCKED: Caller attempted to accept their own call.`);
      return;
    }

    // Defensive Guard: Only accept if the call is ringing
    if (activeCall.status !== 'ringing') {
      console.warn(`[Page] [${now}] handleAccept BLOCKED: Call is in state "${activeCall.status}", not "ringing".`);
      return;
    }

    console.log(`[Page] [${now}] SUCCESS: Manually sending "accepted" status for call ${activeCall._id}`);
    updateCallStatus({ callId: activeCall._id, status: 'accepted' });
    
    // Reset the click ref after a short delay
    setTimeout(() => { manualClickRef.current = false; }, 2000);
  };

  const handleReject = () => {
    console.log(`[Page] User clicked REJECT for call ${activeCall?._id}`);
    if (activeCall) updateCallStatus({ callId: activeCall._id, status: 'rejected' });
  };

  const handleEnd = () => {
    console.log(`[Page] User clicked END for call ${activeCall?._id}`);
    if (activeCall) updateCallStatus({ callId: activeCall._id, status: 'ended' });
    setIsMinimized(false);
  };

  return (
    <div className="h-screen flex bg-[color:var(--chat-bg)] relative overflow-hidden selection:bg-blue-500/30">
      {/* Subtle Background Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/5 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-indigo-600/5 rounded-full blur-[100px] pointer-events-none"></div>
      
      <Sidebar 
        onSelectConversation={setSelectedConversationId} 
        selectedConversationId={selectedConversationId} 
        onOpenSettings={() => setIsSettingsOpen(true)}
      />
      <ChatArea conversationId={selectedConversationId} />
      
      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        currentUser={currentUserDoc} 
      />

      {activeCall && currentUserDoc && (
        <CallModal 
          key={activeCall._id}
          isOpen={true}
          isMinimized={isMinimized}
          onMinimize={() => setIsMinimized(true)}
          onMaximize={() => setIsMinimized(false)}
          callId={activeCall._id}
          userId={currentUserDoc?._id}
          isCaller={activeCall.callerId.toString() === currentUserDoc?._id?.toString()}
          activeCallDoc={activeCall}
          type={activeCall.type as 'voice' | 'video'}
          allUsers={allUsers}
          status={
            activeCall.status === 'ringing' 
              ? (activeCall.callerId.toString() === currentUserDoc?._id?.toString() ? 'outgoing' : 'ringing')
              : activeCall.status as any
          }
          otherUser={otherUser}
          onAccept={handleAccept}
          onReject={handleReject}
          onEnd={handleEnd}
        />
      )}
    </div>
  );
}

export default function Home() {
  return (
    <ThemeProvider defaultTheme="dark" storageKey="chat-theme">
      <LandingContent />
    </ThemeProvider>
  );
}
