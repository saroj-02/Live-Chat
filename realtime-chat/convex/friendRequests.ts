import { mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";

// Send a friend request to another user by Clerk ID
export const sendFriendRequestByClerkId = mutation({
  args: { 
    clerkId: v.string(), 
    receiverName: v.optional(v.string()), 
    receiverImage: v.optional(v.string()),
    senderClerkId: v.optional(v.string())
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.senderClerkId;
    
    if (!currentClerkId) {
      return { success: false, message: "Unauthorized: could not identify sender. Try refreshing." };
    }

    // Get current user (sender)
    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) {
      console.log("Sender not found for clerkId:", currentClerkId);
      return { success: false, message: "Your account is not set up. Please sign out and sign back in." };
    }

    console.log("Sender found:", currentUser._id, "clerkId:", currentClerkId);

    // Guard: can't send to yourself
    if (currentClerkId === args.clerkId) {
      return { success: false, message: "You cannot send a friend request to yourself." };
    }

    // Get receiver user
    const receiver = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", args.clerkId))
      .unique();

    if (!receiver) {
      console.log("Receiver placeholder needed for clerkId:", args.clerkId);
      // Receiver hasn't signed into the app yet — create a placeholder so the
      // request is valid when they eventually log in and createOrUpdateUser runs.
      const receiverId = await ctx.db.insert("users", {
        clerkId: args.clerkId,
        name: args.receiverName || "User",
        image: args.receiverImage || "",
        online: false,
      });

      const requestId = await ctx.db.insert("friendRequests", {
        sender: currentUser._id,
        receiver: receiverId,
        status: "pending",
        createdAt: Date.now(),
      });

      console.log("New placeholder receiver and request created:", requestId);
      return { success: true, requestId };
    }

    console.log("Receiver found:", receiver._id, "clerkId:", args.clerkId);
    const receiverId = receiver._id;

    // Can't send request to yourself
    if (currentUser._id.toString() === receiverId.toString()) {
      return { success: false, message: "Cannot send friend request to yourself" };
    }

    // Check if a request already exists in either direction
    const existingRequest = await ctx.db
      .query("friendRequests")
      .filter((q) =>
        q.or(
          q.and(
            q.eq(q.field("sender"), currentUser._id),
            q.eq(q.field("receiver"), receiverId)
          ),
          q.and(
            q.eq(q.field("sender"), receiverId),
            q.eq(q.field("receiver"), currentUser._id)
          )
        )
      )
      .first();

    if (existingRequest) {
      if (existingRequest.status === "accepted") {
        return { success: false, message: "You are already friends with this user" };
      }
      if (existingRequest.status === "pending") {
        if (existingRequest.sender.toString() === currentUser._id.toString()) {
          return { success: false, message: "Friend request already sent" };
        } else {
          // The other user already sent a request — auto-accept it
          await ctx.db.patch(existingRequest._id, { status: "accepted" });
          return { success: true, message: "Friend request accepted" };
        }
      }
      if (existingRequest.status === "rejected") {
        // Re-send the rejected request
        await ctx.db.patch(existingRequest._id, { status: "pending", createdAt: Date.now() });
        return { success: true, message: "Friend request re-sent" };
      }
    }

    // Create new friend request
    const requestId = await ctx.db.insert("friendRequests", {
      sender: currentUser._id,
      receiver: receiverId,
      status: "pending",
      createdAt: Date.now(),
    });

    return { success: true, requestId };
  },
});


// Accept a friend request
export const acceptFriendRequest = mutation({
  args: { requestId: v.id("friendRequests"), clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.clerkId;
    if (!currentClerkId) {
      throw new ConvexError("Unauthorized");
    }

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) {
      throw new ConvexError("User not found");
    }

    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError("Friend request not found");
    }

    if (request.receiver.toString() !== currentUser._id.toString()) {
      throw new ConvexError("Not authorized to accept this request");
    }

    if (request.status !== "pending") {
      throw new ConvexError("This request is no longer pending");
    }

    await ctx.db.patch(args.requestId, { status: "accepted" });

    return { success: true };
  },
});

// Reject a friend request
export const rejectFriendRequest = mutation({
  args: { requestId: v.id("friendRequests"), clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.clerkId;
    if (!currentClerkId) {
      throw new ConvexError("Unauthorized");
    }

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) {
      throw new ConvexError("User not found");
    }

    const request = await ctx.db.get(args.requestId);
    if (!request) {
      throw new ConvexError("Friend request not found");
    }

    if (request.receiver.toString() !== currentUser._id.toString()) {
      throw new ConvexError("Not authorized to reject this request");
    }

    if (request.status !== "pending") {
      throw new ConvexError("This request is no longer pending");
    }

    await ctx.db.patch(args.requestId, { status: "rejected" });

    return { success: true };
  },
});

// Get pending friend requests received by the current user
export const getPendingRequests = query({
  args: { clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = args.clerkId || identity?.subject;
    if (!currentClerkId) return [];

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) {
      console.log("CurrentUser not found for pending requests:", currentClerkId);
      return [];
    }

    console.log("Fetching pending requests for receiver:", currentUser._id);
    const requests = await ctx.db
      .query("friendRequests")
      .withIndex("by_receiver_status", (q) =>
        q.eq("receiver", currentUser._id).eq("status", "pending")
      )
      .collect();

    console.log("Found", requests.length, "pending requests");

    const requestsWithSender = await Promise.all(
      requests.map(async (req) => {
        const sender = await ctx.db.get(req.sender);
        return {
          ...req,
          senderDetails: sender,
        };
      })
    );

    return requestsWithSender;
  },
});

// Get pending friend requests sent by the current user
export const getSentRequests = query({
  args: { clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = args.clerkId || identity?.subject;
    if (!currentClerkId) return [];

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) return [];

    const requests = await ctx.db
      .query("friendRequests")
      .withIndex("by_sender_status", (q) =>
        q.eq("sender", currentUser._id).eq("status", "pending")
      )
      .collect();

    const requestsWithReceiver = await Promise.all(
      requests.map(async (req) => {
        const receiver = await ctx.db.get(req.receiver);
        return {
          ...req,
          receiverDetails: receiver,
        };
      })
    );

    return requestsWithReceiver;
  },
});

// Get list of friends (accepted connections)
export const getFriends = query({
  args: { clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = args.clerkId || identity?.subject;
    if (!currentClerkId) return [];

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!currentUser) {
      console.log("CurrentUser not found for friends list:", currentClerkId);
      return [];
    }

    console.log("Fetching friends for user:", currentUser._id);
    const sentRequests = await ctx.db
      .query("friendRequests")
      .withIndex("by_sender_status", (q) =>
        q.eq("sender", currentUser._id).eq("status", "accepted")
      )
      .collect();

    const receivedRequests = await ctx.db
      .query("friendRequests")
      .withIndex("by_receiver_status", (q) =>
        q.eq("receiver", currentUser._id).eq("status", "accepted")
      )
      .collect();

    console.log("Found", sentRequests.length, "sent and", receivedRequests.length, "received accepted requests");

    const friendIds = new Set<string>();
    const friends: any[] = [];

    for (const req of sentRequests) {
      const receiverIdStr = req.receiver.toString();
      if (!friendIds.has(receiverIdStr)) {
        friendIds.add(receiverIdStr);
        const friend = await ctx.db.get(req.receiver);
        if (friend) friends.push(friend);
      }
    }

    for (const req of receivedRequests) {
      const senderIdStr = req.sender.toString();
      if (!friendIds.has(senderIdStr)) {
        friendIds.add(senderIdStr);
        const friend = await ctx.db.get(req.sender);
        if (friend) friends.push(friend);
      }
    }

    return friends;
  },
});

// Check if two users are friends
export const areFriends = query({
  args: { otherUserId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return false;

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!currentUser) return false;

    const request = await ctx.db
      .query("friendRequests")
      .filter((q) =>
        q.or(
          q.and(
            q.eq(q.field("sender"), currentUser._id),
            q.eq(q.field("receiver"), args.otherUserId)
          ),
          q.and(
            q.eq(q.field("sender"), args.otherUserId),
            q.eq(q.field("receiver"), currentUser._id)
          )
        )
      )
      .filter((q) => q.eq(q.field("status"), "accepted"))
      .first();

    return !!request;
  },
});

// Get friend request status for a specific user
export const getFriendRequestStatus = query({
  args: { otherUserId: v.id("users") },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!currentUser) return null;

    const request = await ctx.db
      .query("friendRequests")
      .filter((q) =>
        q.or(
          q.and(
            q.eq(q.field("sender"), currentUser._id),
            q.eq(q.field("receiver"), args.otherUserId)
          ),
          q.and(
            q.eq(q.field("sender"), args.otherUserId),
            q.eq(q.field("receiver"), currentUser._id)
          )
        )
      )
      .first();

    if (!request) return null;

    return {
      status: request.status,
      isSender: request.sender.toString() === currentUser._id.toString(),
      requestId: request._id,
    };
  },
});

// Get all users with their friendship status relative to the current user
export const getUsersForFind = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", identity.subject))
      .unique();

    if (!currentUser) return [];

    const allUsers = await ctx.db.query("users").collect();

    const allRequests = await ctx.db
      .query("friendRequests")
      .filter((q) =>
        q.or(
          q.eq(q.field("sender"), currentUser._id),
          q.eq(q.field("receiver"), currentUser._id)
        )
      )
      .collect();

    // Map other user IDs to their status with the current user
    const friendshipMap = new Map();
    const currentUserIdStr = currentUser._id.toString();
    
    for (const req of allRequests) {
      const senderIdStr = req.sender.toString();
      const receiverIdStr = req.receiver.toString();
      
      const otherUserIdStr = senderIdStr === currentUserIdStr 
        ? receiverIdStr 
        : senderIdStr;
      
      // Determine if the current user is the sender of the request
      const isSender = senderIdStr === currentUserIdStr;
      
      friendshipMap.set(otherUserIdStr, {
        status: req.status,
        isSender: isSender,
        requestId: req._id
      });
    }

    const usersWithStatus = allUsers
      .filter((user) => user._id.toString() !== currentUser._id.toString())
      .map((user) => {
        const friendship = friendshipMap.get(user._id.toString());
        return {
          ...user,
          friendshipStatus: friendship?.status || "none",
          isSender: friendship?.isSender || false,
          requestId: friendship?.requestId,
        };
      });

    return usersWithStatus;
  },
});

export const getNonFriends = getUsersForFind;

export const getDebugData = query({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").collect();
    const requests = await ctx.db.query("friendRequests").collect();
    return { users, requests };
  },
});

