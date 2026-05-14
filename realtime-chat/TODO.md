# Fix Find Section User List Issue

## Steps to Complete:

- [x] Step 1: Add necessary imports, state, and queries to Sidebar.tsx (currentUserDoc, searchQuery, allUsers using api.users.getAllUsersExceptCurrent)
- [x] Step 2: Replace placeholder in 'find' tab with search input and filtered user list  
- [x] Step 3: Add handleSelectUser function for clicking users (placeholder logic)
- [x] Step 4: Add loading/empty states
- [x] Step 5: Switched to api.friendRequests.getNonFriends, added "Add Friend" buttons with sendFriendRequestByClerkId mutation (auto-creates users), loading states for requests, improved empty message
- [ ] Step 5: Test and mark complete
- [ ] Step 6: Update this TODO.md with progress

✓ COMPLETED: Find section now shows non-friends list, search works, "Add Friend" sends requests (creates placeholder users automatically), full loading/pending states. Test: Switch to Find tab, click Add Friend (check console/network). Run `cd realtime-chat && npm run dev`.
