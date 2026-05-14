"use client";

import React, { useMemo, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useUser, SignOutButton } from "@clerk/nextjs";
import { Id } from "@/convex/_generated/dataModel";
import { LogOut, X as XIcon, MessageSquarePlus, UserPlus, Users, UserCheck, Check, Clock } from "lucide-react";
import clsx from "clsx";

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
  isGroup: boolean;
  name?: string;
  lastMessage?: string;
  lastMessageAt?: number;
  lastMessageSender?: Id<"users">;
}

interface FriendRequest {
  _id: Id<"friendRequests">;
  sender: Id<"users">;
  receiver: Id<"users">;
  status: string;
  createdAt: number;
  senderDetails?: User;
  receiverDetails?: User;
}

interface SidebarProps {
  onSelectConversation: (conversationId: Id<"conversations">) => void;
  selectedConversationId: Id<"conversations"> | null;
}

type TabType = "friends" | "requests" | "find";

export function Sidebar({ onSelectConversation, selectedConversationId }: SidebarProps) {
  const { user: currentUser, isLoaded } = useUser();
  const [activeTab, setActiveTab] = useState<TabType>("friends");
  const [searchQuery, setSearchQuery] = useState("");
  
  const currentUserDoc = useQuery(api.users.getUserByClerkId, {
    clerkId: currentUser ? currentUser.id : "skip",
  }) as User | null;

  const friends = useQuery(api.friendRequests.getFriends) as User[] | undefined;
  const pendingRequests = useQuery(api.friendRequests.getPendingRequests) as FriendRequest[] | undefined;
  const sentRequests = useQuery(api.friendRequests.getSentRequests) as FriendRequest[] | undefined;
  const conversations = useQuery((api as any).conversations.getMyConversations) as Conversation[] | undefined;
  const allUsers = useQuery(api.users.getUsers) as User[] | undefined;

  const sendFriendRequest = useMutation(api.friendRequests.sendFriendRequest);
  const acceptFriendRequest = useMutation(api.friendRequests.acceptFriendRequest);
  const rejectFriendRequest = useMutation(api.friendRequests.rejectFriendRequest);
  const getOrCreateConversation = useMutation((api as any).conversations.getOrCreateConversation);

  if (!isLoaded || !currentUser) {
    return <SidebarSkeleton />;
  }

  return (
    <aside className="w-80 bg-[color:var(--sidebar-bg)] flex flex-col h-full border-r border-[color:var(--border-color)]">
      <UserProfileHeader user={currentUser} />
      <TabNavigation activeTab={activeTab} setActiveTab={setActiveTab} pendingRequests={pendingRequests} />
      {activeTab !== "requests" && (
        <SearchBar query={searchQuery} onQueryChange={setSearchQuery} />
      )}
      <div className="flex-1 overflow-y-auto">
        {activeTab === "friends" && (
          <FriendsList 
            friends={friends || []} 
            conversations={conversations || []}
            currentUserDoc={currentUserDoc}
            searchQuery={searchQuery}
            onSelectConversation={onSelectConversation}
          />
        )}
        {activeTab === "requests" && (
          <FriendRequestsList 
            pendingRequests={pendingRequests || []}
            sentRequests={sentRequests || []}
            onAccept={acceptFriendRequest}
            onReject={rejectFriendRequest}
          />
        )}
        {activeTab === "find" && (
          <FindFriendsList 
            allUsers={allUsers || []}
            friends={friends || []}
            pendingRequests={pendingRequests || []}
            sentRequests={sentRequests || []}
            searchQuery={searchQuery}
            onSendRequest={sendFriendRequest}
            currentUserDoc={currentUserDoc}
          />
        )}
      </div>
    </aside>
  );
}

const TabNavigation = ({ activeTab, setActiveTab, pendingRequests }: { 
  activeTab: TabType; 
  setActiveTab: (tab: TabType) => void;
  pendingRequests: FriendRequest[] | undefined;
}) => {
  const requestCount = pendingRequests?.length || 0;
  const tabs = [
    { id: "friends" as TabType, label: "Friends", icon: Users },
    { id: "requests" as TabType, label: "Requests", icon: UserCheck, badge: requestCount },
    { id: "find" as TabType, label: "Find Friends", icon: UserPlus },
  ];

  return (
    <div className="flex border-b border-[color:var(--border-color)]">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={clsx(
              "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-all relative",
              {
                "text-white border-b-2 border-blue-500 bg-blue-600": isActive,
                "text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)] hover:bg-[color:var(--item-hover-bg)]": !isActive,
              }
            )}
          >
            <Icon className="w-4 h-4" />
            <span className="hidden lg:inline">{tab.label}</span>
            {tab.badge && tab.badge > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};

const UserProfileHeader = ({ user }: { user: any }) => (
  <div className="p-4 border-b border-[color:var(--border-color)] flex items-center justify-between">
    <div className="flex items-center gap-3">
      <div className="relative">
        <img src={user?.imageUrl || "/default-avatar.png"} className="w-11 h-11 rounded-full object-cover" alt={user?.fullName || "User"} />
        <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-[color:var(--sidebar-bg)] rounded-full"></span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-base text-[color:var(--text-primary)] truncate">{user?.fullName || "User"}</p>
        <p className="text-xs text-[color:var(--text-secondary)]">Online</p>
      </div>
    <div className="flex items-center gap-2">
      <SignOutButton>
        <button className="p-2 rounded-lg text-[color:var(--text-secondary)] hover:bg-[color:var(--item-hover-bg)] hover:text-[color:var(--text-primary)] transition-colors" title="Sign out">
          <LogOut className="h-5 w-5" />
        </button>
      </SignOutButton>
    </div>
);

const SearchBar = ({ query, onQueryChange }: { query: string; onQueryChange: (q: string) => void }) => (
  <div className="px-3 py-2">
    <div className="relative">
      <input
        type="text"
        placeholder="Search friends..."
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        className="w-full h-9 rounded-md bg-[color:var(--input-bg)] border border-[color:var(--border-color)] text-sm text-[color:var(--text-primary)] pl-9 pr-8 focus:outline-none focus:ring-1 focus:ring-[color:var(--accent-color)] placeholder:text-[color:var(--text-secondary)]"
      />
      {query && (
        <button onClick={() => onQueryChange("")} className="absolute inset-y-0 right-0 flex items-center pr-3 text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]">
          <XIcon className="h-4 w-4" />
        </button>
      )}
    </div>
);

const FriendsList = ({ friends, conversations, currentUserDoc, searchQuery, onSelectConversation }: { 
  friends: User[] | undefined; 
  conversations: Conversation[];
  currentUserDoc: User | null;
  searchQuery: string;
  onSelectConversation: (id: Id<"conversations">) => void;
}) => {
  const getOrCreateConversation = useMutation((api as any).conversations.getOrCreateConversation);

  if (friends === undefined) {
    return <div className="flex items-center justify-center h-full"><div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>;
  }

  const filteredFriends = useMemo(() => {
    if (!friends) return [];
    return searchQuery ? friends.filter((f) => f.name.toLowerCase().includes(searchQuery.toLowerCase())) : friends;
  }, [friends, searchQuery]);

  const handleFriendClick = async (friendId: Id<"users">) => {
    try {
      const conversationId = await getOrCreateConversation({ otherUserId: friendId });
      onSelectConversation(conversationId);
    } catch (error) {
      console.error("Error creating conversation:", error);
    }
  };

  if (filteredFriends.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 py-8">
        <div className="w-16 h-16 rounded-full bg-[color:var(--input-bg)] flex items-center justify-center mb-4">
          <Users className="w-8 h-8 text-[color:var(--text-secondary)]" />
        </div>
        <h3 className="font-semibold text-[color:var(--text-primary)] text-base">
          {searchQuery ? "No Friends Found" : "No Friends Yet"}
        </h3>
        <p className="text-sm text-[color:var(--text-secondary)] mt-1">
          {searchQuery ? "Try a different search." : "Find friends to start chatting!"}
        </p>
      </div>
    );
  }

  return (
    <div className="py-2">
      {filteredFriends.map((friend) => (
        <div key={friend._id} onClick={() => handleFriendClick(friend._id)} className="flex items-center gap-3.5 p-3 mx-2 my-1 rounded-lg cursor-pointer hover:bg-[color:var(--item-hover-bg)] transition-all">
          <div className="relative flex-shrink-0">
            <img src={friend.image} className="w-10 h-10 rounded-full object-cover" alt={friend.name} />
            {friend.online && <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-500 border-2 border-[color:var(--sidebar-bg)] rounded-full"></span>}
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-sm text-[color:var(--text-primary)] truncate">{friend.name}</p>
            <p className="text-xs text-[color:var(--text-secondary)]">{friend.online ? 'Active now' : 'Offline'}</p>
          </div>
          <MessageSquarePlus className="w-5 h-5 text-[color:var(--text-secondary)]" />
        </div>
      ))}
    </div>
  );
};

const FriendRequestsList = ({ pendingRequests, sentRequests, onAccept, onReject }: { 
  pendingRequests: FriendRequest[];
  sentRequests: FriendRequest[];
  onAccept: any;
  onReject: any;
}) => {
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  const handleAccept = async (requestId: Id<"friendRequests">) => {
    setAcceptingId(requestId as string);
    try { await onAccept({ requestId }); } catch (error) { console.error("Error accepting request:", error); }
    setAcceptingId(null);
  };

  const handleReject = async (requestId: Id<"friendRequests">) => {
    setRejectingId(requestId as string);
    try { await onReject({ requestId }); } catch (error) { console.error("Error rejecting request:", error); }
    setRejectingId(null);
  };

  return (
    <div className="py-2">
      {pendingRequests.length > 0 && (
        <div className="px-3 py-2">
          <h3 className="text-xs font-semibold text-[color:var(--text-secondary)] uppercase tracking-wider mb-2">
            Friend Requests ({pendingRequests.length})
          </h3>
          {pendingRequests.map((request) => (
            <div key={request._id} className="flex items-center gap-3 p-3 my-2 bg-[color:var(--input-bg)] rounded-xl border border-[color:var(--border-color)]">
              <img src={request.senderDetails?.image || "/default-avatar.png"} className="w-12 h-12 rounded-full object-cover" alt={request.senderDetails?.name} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-[color:var(--text-primary)] truncate">
                  {request.senderDetails?.name || "Unknown User"}
                </p>
                <p className="text-xs text-[color:var(--text-secondary)]">Wants to connect</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleAccept(request._id)} disabled={acceptingId === request._id} className="p-2 bg-green-500 text-white rounded-lg hover:bg-green-600 disabled:opacity-50 transition-colors">
                  {acceptingId === request._id ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                </button>
                <button onClick={() => handleReject(request._id)} disabled={rejectingId === request._id} className="p-2 bg-red-500 text-white rounded-lg hover:bg-red-600 disabled:opacity-50 transition-colors">
                  {rejectingId === request._id ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <XIcon className="w-4 h-4" />
                  )}
                </button>
              </div>
          ))}
        </div>
      )}

      {sentRequests.length > 0 && (
        <div className="px-3 py-2 mt-4">
          <h3 className="text-xs font-semibold text-[color:var(--text-secondary)] uppercase tracking-wider mb-2">
            Sent Requests ({sentRequests.length})
          </h3>
          {sentRequests.map((request) => (
            <div key={request._id} className="flex items-center gap-3 p-3 my-2 bg-[color:var(--input-bg)] rounded-xl border border-[color:var(--border-color)]">
              <img src={request.receiverDetails?.image || "/default-avatar.png"} className="w-12 h-12 rounded-full object-cover" alt={request.receiverDetails?.name} />
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-[color:var(--text-primary)] truncate">
                  {request.receiverDetails?.name || "Unknown User"}
                </p>
                <div className="flex items-center gap-1 text-xs text-yellow-500">
                  <Clock className="w-3 h-3" />
                  <span>Pending</span>
                </div>
              <Clock className="w-5 h-5 text-yellow-500" />
            </div>
          ))}
        </div>
      )}

      {pendingRequests.length === 0 && sentRequests.length === 0 && (
        <div className="flex flex-col items-center justify-center h-full text-center px-6 py-8">
          <div className="w-16 h-16 rounded-full bg-[color:var(--input-bg)] flex items-center justify-center mb-4">
            <UserCheck className="w-8 h-8 text-[color:var(--text-secondary)]" />
          </div>
          <h3 className="font-semibold text-[color:var(--text-primary)] text-base">
            No Pending Requests
          </h3>
          <p className="text-sm text-[color:var(--text-secondary)] mt-1">
            When someone sends you a friend request, it will appear here.
          </p>
        </div>
      )}
    </div>
  );
};

const FindFriendsList = ({ allUsers, friends, pendingRequests, sentRequests, searchQuery, onSendRequest, currentUserDoc }: { 
  allUsers: User[];
  friends: User[];
  pendingRequests: FriendRequest[];
  sentRequests: FriendRequest[];
  searchQuery: string;
  onSendRequest: any;
  currentUserDoc: User | null;
}) => {
  const [sendingId, setSendingId] = useState<string | null>(null);

  const getUserStatus = (userId: Id<"users">) => {
    const friend = friends.find(f => f._id === userId);
    if (friend) return "friends";
    const sent = sentRequests.find(r => r.receiver === userId);
    if (sent) return "request_sent";
    const pending = pendingRequests.find(p => p.sender === userId);
    if (pending) return "request_received";
    return "none";
  };

  const handleSendRequest = async (userId: Id<"users">) => {
    setSendingId(userId as string);
    try {
      await onSendRequest({ receiverId: userId });
    } catch (error) {
      console.error("Error sending friend request:", error);
      alert("Failed to send friend request. Make sure both users exist in the database.");
    }
    setSendingId(null);
  };

  const filteredUsers = useMemo(() => {
    if (!allUsers) return [];
    return searchQuery ? allUsers.filter((u) => u.name?.toLowerCase().includes(searchQuery.toLowerCase())) : allUsers;
  }, [allUsers, searchQuery]);

  if (filteredUsers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6 py-8">
        <div className="w-16 h-16 rounded-full bg-[color:var(--input-bg)] flex items-center justify-center mb-4">
          <UserPlus className="w-8 h-8 text-[color:var(--text-secondary)]" />
        </div>
        <h3 className="font-semibold text-[color:var(--text-primary)] text-base">
          {searchQuery ? "No Users Found" : "No Users Available"}
        </h3>
        <p className="text-sm text-[color:var(--text-secondary)] mt-1">
          {searchQuery ? "Try a different search." : "No other users on the platform."}
        </p>
      </div>
    );
  }

  return (
    <div className="py-2">
      <div className="px-3 py-2">
        <h3 className="text-xs font-semibold text-[color:var(--text-secondary)] uppercase tracking-wider mb-2">
          All Users
        </h3>
      </div>
      {filteredUsers.map((user) => {
        const status = getUserStatus(user._id);
        const isLoading = sendingId === (user._id as string);
        
        return (
          <div key={user._id} className="flex items-center gap-3 p-3 mx-2 my-1 rounded-lg hover:bg-[color:var(--item-hover-bg)] transition-all">
            <div className="relative flex-shrink-0">
              <img src={user.image} className="w-12 h-12 rounded-full object-cover" alt={user.name} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm text-[color:var(--text-primary)] truncate">{user.name}</p>
              <p className="text-xs text-[color:var(--text-secondary)]">{user.online ? 'Active now' : 'Offline'}</p>
            </div>
            
            {status === "friends" && (
              <div className="flex items-center gap-1 text-green-500 text-xs font-medium">
                <UserCheck className="w-4 h-4" />
                <span>Friends</span>
              </div>
            )}
            
            {status === "request_received" && (
              <div className="flex items-center gap-1 text-yellow-500 text-xs font-medium">
                <Clock className="w-4 h-4" />
                <span>Pending</span>
              </div>
            )}
            
            {status === "request_sent" && (
              <div className="flex items-center gap-1 text-blue-500 text-xs font-medium">
                <Clock className="w-4 h-4" />
                <span>Sent</span>
              </div>
            )}
            
            {status === "none" && (
              <button
                onClick={() => handleSendRequest(user._id)}
                disabled={isLoading}
                className={clsx(
                  "w-10 h-10 rounded-full transition-all flex items-center justify-center",
                  {
                    "bg-blue-500 text-white hover:bg-blue-600": !isLoading,
                    "opacity-50 cursor-not-allowed": isLoading,
                  }
                )}
              >
                {isLoading ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};

const SidebarSkeleton = () => (
  <div className="w-80 bg-[color:var(--sidebar-bg)] flex flex-col h-full border-r border-[color:var(--border-color)] p-4 space-y-4 animate-pulse">
    <div className="flex items-center gap-3">
      <div className="w-12 h-12 rounded-full bg-[color:var(--input-bg)]"></div>
      <div className="flex-1 space-y-2">
        <div className="h-4 w-3/4 bg-[color:var(--input-bg)] rounded"></div>
        <div className="h-3 w-1/2 bg-[color:var(--input-bg)] rounded"></div>
    </div>
    <div className="h-10 bg-[color:var(--input-bg)] rounded-lg"></div>
    <div className="space-y-3 pt-4">
      {[...Array(6)].map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[color:var(--input-bg)]"></div>
          <div className="flex-1 space-y-2">
            <div className="h-4 w-full bg-[color:var(--input-bg)] rounded"></div>
            <div className="h-3 w-2/3 bg-[color:var(--input-bg)] rounded"></div>
        </div>
      ))}
    </div>
);
