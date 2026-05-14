import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

const callArgs = {
  // Unique version ID to force Convex sync: 2026-03-27-v3-polyfill
  receiverId: v.optional(v.id("users")),
  conversationId: v.optional(v.id("conversations")),
  type: v.string(), // "voice" | "video"
  clerkId: v.optional(v.string()),
};

const callHandler = async (ctx: any, args: any) => {
  const identity = await ctx.auth.getUserIdentity();
  const currentClerkId = identity?.subject || args.clerkId;
  if (!currentClerkId) throw new Error("Unauthorized");

  const caller = await ctx.db
    .query("users")
    .withIndex("by_clerk", (q: any) => q.eq("clerkId", currentClerkId))
    .unique();

  if (!caller) throw new Error("Caller not found");

  // End any existing active calls for BOTH caller and receiver to prevent stale sessions
  const existingCalls = await ctx.db
    .query("calls")
    .filter((q: any) => 
      q.or(
        q.eq(q.field("callerId"), caller._id),
        q.eq(q.field("receiverId"), caller._id),
        args.receiverId ? q.eq(q.field("callerId"), args.receiverId) : q.false(),
        args.receiverId ? q.eq(q.field("receiverId"), args.receiverId) : q.false()
      )
    )
    .filter((q: any) => q.or(q.eq(q.field("status"), "ringing"), q.eq(q.field("status"), "accepted")))
    .collect();

  for (const call of existingCalls) {
    console.log("[Convex] Auto-terminating stale call", call._id, "for new session");
    await ctx.db.patch(call._id, { status: "ended" });
  }

  return await ctx.db.insert("calls", {
    callerId: caller._id,
    receiverId: args.receiverId,
    conversationId: args.conversationId,
    type: args.type,
    status: "ringing",
    createdAt: Date.now(),
  });
};

export const startCall = mutation({ args: callArgs, handler: callHandler });
export const initiateCall = mutation({ args: callArgs, handler: callHandler });

// Unique version ID to force Convex sync: 2026-03-30-v5-sync
export const updateCallStatus = mutation({
  args: {
    callId: v.id("calls"),
    status: v.optional(v.string()), // Optional for media-only updates
    signalDataOffer: v.optional(v.string()),
    signalDataAnswer: v.optional(v.string()),
    callerMuted: v.optional(v.boolean()),
    callerVideoOff: v.optional(v.boolean()),
    receiverMuted: v.optional(v.boolean()),
    receiverVideoOff: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject;
    if (!currentClerkId) throw new Error("Unauthorized");

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q: any) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!user) throw new Error("User not found");

    const call = await ctx.db.get(args.callId);
    if (!call) throw new Error("Call not found");

    const now = new Date().toISOString();
    console.log(`[Convex] [${now}] updateCallStatus called by ${user.name} (${user._id}) for call ${args.callId} with status: ${args.status}`);

    // 3. VALIDATION: Strict transition and authorization for accepting calls
    if (args.status === "accepted") {
      console.log(`[Convex] [${now}] ${user.name} Action: ACCEPT call ${call._id}. Current DB Status: ${call.status}`);

      if (call.status !== "ringing") {
        console.warn(`[Convex] [${now}] REJECTED: Call ${call._id} is already ${call.status}. Ignoring redundant Accept.`);
        return; 
      }

      const isRecipient = call.receiverId?.toString() === user._id.toString();
      const isCaller = call.callerId.toString() === user._id.toString();
      const isGroupMember = call.conversationId && !call.receiverId; 
      
      console.log(`[Convex] [${now}] Role check for ${user.name}: isRecipient=${isRecipient}, isCaller=${isCaller}, isGroupMember=${isGroupMember}, clerkId=${user.clerkId}, callerId=${call.callerId}`);

      if (isCaller) {
        console.error(`[Convex] [${now}] ILLEGAL: Caller ${user.name} (${user._id}) tried to accept their own call ${call._id}. (clerkId: ${user.clerkId})`);
        throw new Error("Unauthorized: Callers cannot accept their own calls");
      }

      if (!isRecipient && !isGroupMember) {
        console.error(`[Convex] [${now}] UNAUTHORIZED: User ${user.name} (${user._id}) tried to accept call ${call._id} but is neither recipient nor group member.`);
        throw new Error("Unauthorized: Only recipients or group members can accept calls");
      }
      
      console.log(`[Convex] [${now}] SUCCESS: Call ${call._id} officially accepted by ${user.name} (${user._id})`);
    }

    const patch: any = {};
    if (args.status) patch.status = args.status;
    if (args.signalDataOffer) patch.signalDataOffer = args.signalDataOffer;
    if (args.signalDataAnswer) patch.signalDataAnswer = args.signalDataAnswer;
    if (args.callerMuted !== undefined) patch.callerMuted = args.callerMuted;
    if (args.callerVideoOff !== undefined) patch.callerVideoOff = args.callerVideoOff;
    if (args.receiverMuted !== undefined) patch.receiverMuted = args.receiverMuted;
    if (args.receiverVideoOff !== undefined) patch.receiverVideoOff = args.receiverVideoOff;
    await ctx.db.patch(args.callId, patch);
  },
});

// Generalized Signaling for Multi-Peer (Conferencing)
export const addCallSignal = mutation({
  args: {
    callId: v.id("calls"),
    userId: v.id("users"),
    type: v.string(), // "offer" | "answer" | "ice-candidate"
    data: v.string(), // JSON string for the description/candidate
    toUserId: v.optional(v.id("users")), // Targeted peer in conferencing
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("callSignals", {
      callId: args.callId,
      userId: args.userId,
      type: args.type,
      data: args.data,
      toUserId: args.toUserId,
      createdAt: Date.now(),
    });

    // If it's a join/presence, we just store it. 
    // Status must be explicitly changed via updateCallStatus.
  },
});

export const addIceCandidate = mutation({
  args: {
    callId: v.id("calls"),
    userId: v.id("users"),
    candidate: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("callSignals", {
      callId: args.callId,
      userId: args.userId,
      type: "ice-candidate",
      data: args.candidate,
      createdAt: Date.now(),
    });
  },
});

export const getCallSignals = query({
  args: { callId: v.id("calls") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("callSignals")
      .withIndex("by_call", (q) => q.eq("callId", args.callId))
      .collect();
  },
});

export const getIncomingCall = query({
  args: { clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.clerkId;
    if (!currentClerkId) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!user) return null;

    // Check for direct incoming calls
    const directCall = await ctx.db
      .query("calls")
      .withIndex("by_receiver_status", (q) => 
        q.eq("receiverId", user._id).eq("status", "ringing")
      )
      .first();

    if (directCall) return directCall;

    // Check for group calls
    const ringingCalls = await ctx.db
      .query("calls")
      .filter((q) => q.eq(q.field("status"), "ringing"))
      .collect();

    for (const call of ringingCalls) {
      if (call.conversationId && !call.receiverId) {
        const conversation = await ctx.db.get(call.conversationId);
        if (conversation?.members.some(id => id.toString() === user._id.toString()) && 
            call.callerId.toString() !== user._id.toString()) {
          return call;
        }
      }
    }

    return null;
  },
});

// v2026-03-28-v4-sync-fix
export const getActiveCall = query({
  args: { 
    clerkId: v.optional(v.string()),
    callId: v.optional(v.id("calls")),
    _forceSync: v.optional(v.string()), // Added to force a full schema refresh
  },
  handler: async (ctx, args) => {
    // If a specific callId is provided, return it directly
    if (args.callId) {
      return await ctx.db.get(args.callId);
    }

    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.clerkId;
    if (!currentClerkId) return null;

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!user) return null;

    // 1. Collect all potentially active calls from all roles
    const callerCalls = await ctx.db
      .query("calls")
      .withIndex("by_caller_status", (q) => q.eq("callerId", user._id))
      .filter((q) => q.or(q.eq(q.field("status"), "ringing"), q.eq(q.field("status"), "accepted")))
      .collect();

    const receiverCalls = await ctx.db
      .query("calls")
      .withIndex("by_receiver_status", (q) => q.eq("receiverId", user._id))
      .filter((q) => q.or(q.eq(q.field("status"), "ringing"), q.eq(q.field("status"), "accepted")))
      .collect();

    // 2. Fetch group calls and filter by membership
    const groupCandidateCalls = await ctx.db
      .query("calls")
      .filter((q) => q.and(
        q.eq(q.field("receiverId"), undefined), // receiverId is undefined for groups
        q.or(q.eq(q.field("status"), "ringing"), q.eq(q.field("status"), "accepted"))
      ))
      .collect();
    
    const validGroupCalls = [];
    for (const call of groupCandidateCalls) {
      if (call.conversationId && !call.receiverId) {
        const conversation = await ctx.db.get(call.conversationId);
        if (conversation?.members.some(id => id.toString() === user._id.toString())) {
          validGroupCalls.push(call);
        }
      }
    }

    // 3. Merge and sort by newest first
    const allMatches = [...callerCalls, ...receiverCalls, ...validGroupCalls]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    return allMatches[0] || null;
  },
});

export const getCallHistory = query({
  args: { clerkId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const currentClerkId = identity?.subject || args.clerkId;
    if (!currentClerkId) return [];

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk", (q) => q.eq("clerkId", currentClerkId))
      .unique();

    if (!user) return [];

    const allCalls = await ctx.db.query("calls").order("desc").collect();
    
    // Filter calls: direct calls or group calls where user is a member
    const calls = [];
    for (const call of allCalls) {
      const isDirectParticipant = 
        call.callerId.toString() === user._id.toString() || 
        (call.receiverId && call.receiverId.toString() === user._id.toString());
      
      if (isDirectParticipant) {
        calls.push(call);
        continue;
      }

      if (call.conversationId && !call.receiverId) {
        const conversation = await ctx.db.get(call.conversationId);
        if (conversation?.members.some(id => id.toString() === user._id.toString())) {
          calls.push(call);
        }
      }
    }

    const limitedCalls = calls.slice(0, 50);

    const enrichedCalls = await Promise.all(
      limitedCalls.map(async (call) => {
        const caller = await ctx.db.get(call.callerId);
        const conversation = call.conversationId ? await ctx.db.get(call.conversationId) : null;
        
        let otherUser = null;
        if (call.receiverId) {
          const otherUserId = call.callerId.toString() === user._id.toString() ? call.receiverId : call.callerId;
          otherUser = await ctx.db.get(otherUserId);
        }
        
        return {
          ...call,
          caller,
          conversation,
          otherUser,
          isIncoming: call.receiverId ? call.receiverId.toString() === user._id.toString() : call.callerId.toString() !== user._id.toString(),
        };
      })
    );

    return enrichedCalls;
  },
});
// Force sync dummy
export const forceSync = mutation({
  args: {},
  handler: async (ctx) => {
    return "synced";
  },
});
