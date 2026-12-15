<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

Instructions for coding 

1. Follow best software engineering practices while coding. 
2. Avoid coding redudant functions/methods for anything which already has inbuilt functions or methods from library used.
3. Make use of current official documentation for each complex tasks of that package.
4. The code written must be modular, scalable, and understandable at any point in time.
5. Write methods, functions or class names understandable. Class name would be CamelCase, function name would be snake_case. Each variable must be descriptive enough to understand what it stores (example: product instead of only p). Only helper functions would start with _.
6. The code should be simple and readable and segregated.
7. Each component would have its folder, each independent logic would have its file with meaningful name, Each file name must be in snake_case.
8. Always install libraries which is latest version with no to low to medium vulnerabilites without conflicting with other packages. 
9. Don't clutter any file with bunch of unnecessary functions on each change or modification session.
10. Make the Backend APIs scalable and production ready. Same with frontend use design skills for frontend to make the UX best. Use ShadCN components only No Custom Components needed.  
11. Never do PatchWork always as Fix with smoke and UAT tests along with the best practices.
12. For each database schema change, update `supabase/schemas/`, apply the relevant SQL to the configured Supabase database, and verify the live schema and affected API before marking the change complete. Use `supabase/bootstrap.sql` for fresh databases.
