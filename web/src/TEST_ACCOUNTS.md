# Test Accounts for Zi Wei Divination System

## Creating Test Accounts

Since this is a new system, you need to create accounts first. Here's how:

### Regular User Account

1. **Go to the website** and you'll see the Sign Up page by default
2. **Fill in the form:**
   ```
   Name: Test User
   Email: test@example.com
   Password: test123456
   Confirm Password: test123456
   ```
3. **Click "Sign Up"**
4. You'll be logged in automatically with 100 free points

### Admin Account

1. **Sign up with an admin email:**
   ```
   Name: Admin User
   Email: admin@test.com
   Password: admin123456
   Confirm Password: admin123456
   ```
2. **After login**, you'll see a "⚙️ Admin" button in the navigation
3. **Click it** to access the admin dashboard

### Multiple Test Accounts

Create as many as you need:
- `user1@test.com` / `password123`
- `user2@test.com` / `password123`
- `admin1@test.com` / `password123`
- `admin2@test.com` / `password123`

## What to Test

### As Regular User
1. ✅ Sign up and login
2. ✅ View user profile (check initial 100 points)
3. ✅ Perform a divination (costs 10 points)
4. ✅ Check divination history
5. ✅ Draw daily fortune card
6. ✅ View showcase cases
7. ✅ Purchase points packages (simulated)
8. ✅ Switch language (Chinese/English)

### As Admin User
1. ✅ Access admin dashboard
2. ✅ Add/edit/delete showcase cases
3. ✅ Configure daily fortunes
4. ✅ View all users and their points
5. ✅ Adjust user points (add or remove)
6. ✅ Add card knowledge to the knowledge base
7. ✅ Configure divination prompts

## Common Testing Scenarios

### Scenario 1: New User Flow
1. Sign up → Get 100 points
2. Perform 10 divinations → Points go down to 0
3. Try to divine again → Should show "Insufficient points"
4. Purchase points → Points increase
5. Continue divination

### Scenario 2: Admin Management
1. Login as admin
2. Add 3 new showcase cases
3. Configure next 7 days of fortunes
4. Add knowledge for 5 different cards
5. Search for a user and adjust their points
6. Update the divination prompt template

### Scenario 3: Knowledge Base & RAG
1. As admin, add detailed knowledge for cards:
   - Ziwei (正位) - Main Star
   - Zuofu (正位) - Auxiliary Star
   - Changsheng (正位) - Twelve Stage
2. As user, perform divination
3. Check if the result includes knowledge from the database

## Troubleshooting

### "Invalid email or password"
- **Solution:** You're trying to login without signing up first
- **Action:** Click "Don't have an account? Sign up"

### "Insufficient points"
- **Solution:** You've used all your points
- **Action:** As admin, give yourself more points, or register a new account

### Can't see Admin button
- **Solution:** Your email doesn't contain "admin"
- **Action:** Sign up with a new account using admin email (e.g., admin@test.com)

### Social login not working
- **Expected:** Social login requires OAuth setup in Supabase dashboard
- **Action:** Use email/password authentication for testing

## Database Structure

All data is stored in Supabase KV Store with these prefixes:

```
user:{userId}:profile           - User profile and points
user:{userId}:history:{timestamp} - Divination history
user:{userId}:transaction:{timestamp} - Purchase history
daily:fortune:{date}           - Daily fortune messages
admin:case:{timestamp}         - Showcase cases
admin:knowledge:{cardId}:{r/u}:{timestamp} - Card knowledge
admin:prompt:{timestamp}        - Divination prompts
```

## Next Steps After Testing

1. **Configure Card Knowledge Base**
   - Add all 78 main stars (正逆位)
   - Add all 38 auxiliary stars (正逆位)
   - Add all 24 twelve stages (正逆位)

2. **Set Up Divination Prompts**
   - Test different prompt templates
   - Optimize for better divination results
   - Consider integrating real AI APIs (OpenAI, Anthropic)

3. **Populate Content**
   - Add 10+ showcase cases
   - Configure 30 days of fortunes in advance

4. **Production Checklist**
   - [ ] Remove test accounts
   - [ ] Set up proper admin authentication
   - [ ] Configure OAuth for social login
   - [ ] Set up email verification
   - [ ] Integrate payment gateway
   - [ ] Add rate limiting
   - [ ] Set up monitoring and logging
