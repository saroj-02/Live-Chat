import { NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";

export async function GET() {
  const { userId } = await auth();
  
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const client = await clerkClient();
    const response = await client.users.getUserList({ limit: 100 });
    
    // In Clerk v6, getUserList returns { data: User[] }
    const usersList = response && Array.isArray(response) ? response : response?.data || [];
    
    const users = usersList
      .filter((u: any) => u.id !== userId) // Exclude current user
      .map((u: any) => ({
        _id: u.id, // Mock Convex ID with string for UI mapping
        clerkId: u.id,
        name: u.firstName ? `${u.firstName} ${u.lastName || ""}`.trim() : (u.username || "User"),
        image: u.imageUrl || "/default-avatar.png",
        online: false,
      }));

    return NextResponse.json(users);
  } catch (error) {
    console.error("Error fetching Clerk users:", error);
    // Fallback to fetch if SDK version mismatch
    try {
      const fetchResponse = await fetch("https://api.clerk.com/v1/users?limit=100", {
        headers: {
          Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
          "Content-Type": "application/json",
        },
      });
      const data = await fetchResponse.json();
      const usersList = Array.isArray(data) ? data : data.data || [];
      
        const clerkUsers = usersList
          .filter((u: any) => u.id !== userId)
          .map((u: any) => ({
            _id: u.id,
            clerkId: u.id,
            name: u.first_name ? `${u.first_name} ${u.last_name || ""}`.trim() : (u.username || "User"),
            image: u.profile_image_url || u.image_url || "/default-avatar.png",
            online: false,
          }));
        
        return NextResponse.json(clerkUsers);
      } catch (fallbackError) {
        console.error("Fallback fetch also failed:", fallbackError);
        return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
      }
    }
}
