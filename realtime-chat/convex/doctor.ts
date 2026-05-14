import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const repairDatabase = mutation({
  args: {},
  handler: async (ctx) => {
    const allUsers = await ctx.db.query("users").collect();
    const clerkIdMap = new Map<string, any[]>();
    
    // 1. Check for duplicate users
    for (const user of allUsers) {
      if (!clerkIdMap.has(user.clerkId)) {
        clerkIdMap.set(user.clerkId, []);
      }
      clerkIdMap.get(user.clerkId)!.push(user);
    }

    const duplicatesFound = [];
    for (const [clerkId, users] of clerkIdMap.entries()) {
      if (users.length > 1) {
        duplicatesFound.push({ clerkId, count: users.length });
        // Keep the one with the most data or the first one
        const [keep, ...remove] = users;
        for (const r of remove) {
          await ctx.db.delete(r._id);
          
          // Fix friendRequests pointing to deleted user
          const sent = await ctx.db.query("friendRequests").withIndex("by_sender", q => q.eq("sender", r._id)).collect();
          for (const s of sent) await ctx.db.patch(s._id, { sender: keep._id });
          
          const received = await ctx.db.query("friendRequests").withIndex("by_receiver_status", q => q.eq("receiver", r._id)).collect();
          for (const rec of received) await ctx.db.patch(rec._id, { receiver: keep._id });

          // Fix conversations
          const conversations = await ctx.db.query("conversations").collect();
          for (const conv of conversations) {
            if (conv.members.some(m => m.toString() === r._id.toString())) {
              const newMembers = conv.members.map(m => m.toString() === r._id.toString() ? keep._id : m);
              await ctx.db.patch(conv._id, { members: newMembers });
            }
          }
        }
      }
    }

    // 2. Check for orphaned friend requests (one or both users missing)
    const requests = await ctx.db.query("friendRequests").collect();
    let orphanedRequests = 0;
    for (const req of requests) {
      const sender = await ctx.db.get(req.sender);
      const receiver = await ctx.db.get(req.receiver);
      if (!sender || !receiver) {
        await ctx.db.delete(req._id);
        orphanedRequests++;
      }
    }

    return {
      success: true,
      duplicatesRemoved: duplicatesFound.length,
      orphanedRequestsDeleted: orphanedRequests,
    };
  },
});
