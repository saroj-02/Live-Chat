require("dotenv").config({ path: ".env.local" });
const { ConvexHttpClient } = require("convex/browser");
const { api } = require("./convex/_generated/api");

async function main() {
  const convex = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL);
  
  try {
    const result = await convex.mutation(api.friendRequests.sendFriendRequestByClerkId, {
      clerkId: "test_receiver_" + Date.now(),
      receiverName: "Debug Receiver",
      receiverImage: "https://example.com/img.png",
      senderClerkId: "test_sender_" + Date.now(), // Random so it doesn't collide
    });
    console.log("SUCCESS:", result);
  } catch (e) {
    console.error("CONVEX_ERROR:", e.message);
  }
}
main();
