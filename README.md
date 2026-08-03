# Hackathon Admin Backend Setup Guide

This guide will help you set up the backend locally on your machine step by step, even if you are new to Node.js, Prisma, or MySQL.

## 1. Prerequisites

Make sure these are installed on your computer:

- Node.js 18 or newer
- npm (usually comes with Node.js)
- A working database connection URL for Prisma

---

## 2. Open the backend folder

From the project root, go to the backend directory:

```bash
cd backend
```

---

## 3. Install dependencies

Run:

```bash
npm install
```

This will install all required packages for the backend.

---

## 4. Create your environment file

The backend already includes an example environment file.

### On Windows (Command Prompt)

```cmd
copy .env.example .env
```

### On Windows (PowerShell)

```powershell
Copy-Item .env.example .env
```

### On macOS / Linux

```bash
cp .env.example .env
```

Now open the newly created `.env` file and update the values.

### Required values

```env
NODE_ENV=development
PORT=3000

# Paste your database connection URL here
DATABASE_URL="mysql://YOUR_USERNAME:YOUR_PASSWORD@HOST:PORT/DATABASE_NAME"

CORS_ORIGIN=http://localhost:5173
JWT_SECRET=your_super_secret_key_change_in_production
JWT_EXPIRES_IN=7d
```

### Important notes about `.env`

- Paste your database connection string directly into `DATABASE_URL`.
- The value should point to a working MySQL database that is accessible from your machine.
- If you already have a database URL from your hosting provider, local setup, or team, use that directly.

---

## 5. Generate Prisma client

Run:

```bash
npm run prisma:generate
```

This generates the Prisma client that the backend uses.

---

## 6. Run Prisma migrations

Run:

```bash
npm run prisma:migrate
```

This will apply the database schema to your local MySQL database.

If it asks for a migration name, enter something simple like:

```text
init
```

---

## 7. Start the backend

Run:

```bash
npm run dev
```

If everything is configured correctly, the backend should start successfully.

You can test it by opening:

```text
http://localhost:3000/health
```

You should receive a health response from the API.

---

## 8. Useful commands

### Start backend in development mode

```bash
npm run dev
```

### Build the project

```bash
npm run build
```

### Start the built version

```bash
npm start
```

### Open Prisma Studio

```bash
npm run prisma:studio
```

---

## 9. Common issues and fixes

### Issue: `DATABASE_URL` error

Make sure your `.env` file exists and contains a valid MySQL URL.

### Issue: MySQL connection refused

Check that your MySQL server is running.

### Issue: `Access denied for user`

Your MySQL username/password in `DATABASE_URL` is incorrect.

### Issue: Prisma client not generated

Run:

```bash
npm run prisma:generate
```

### Issue: Missing modules

Run:

```bash
npm install
```

---

## 10. Recommended setup summary

If you want the shortest successful path, use this sequence:

```bash
cd backend
npm install
copy .env.example .env
# paste your database URL into the DATABASE_URL field in .env
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

---

## 11. Optional: if you need to set up MySQL yourself

If you do not already have a database URL, you may need to install or run MySQL locally. Common options are:

- XAMPP / WAMP
- MySQL Workbench
- Docker

### Option A: Install MySQL using XAMPP

1. Download and install XAMPP from the official website.
2. Open the XAMPP Control Panel.
3. Start the Apache and MySQL modules.
4. Open your browser and go to:

```text
http://localhost/phpmyadmin
```

5. In phpMyAdmin, click New in the left panel.
6. Create a database with a name such as:

```text
hackathon_admin
```

7. After the database is created, note the connection details:
   - Host: `localhost`
   - Port: `3306`
   - Username: usually `root`
   - Password: usually empty by default

8. Build your Prisma connection URL like this:

```env
DATABASE_URL="mysql://root:@localhost:3306/hackathon_admin"
```

If your MySQL password is not empty, use:

```env
DATABASE_URL="mysql://YOUR_USERNAME:YOUR_PASSWORD@localhost:3306/hackathon_admin"
```

### Option B: Install MySQL using WAMP

1. Download and install WAMP.
2. Start WAMP.
3. Open phpMyAdmin in your browser:

```text
http://localhost/phpmyadmin
```

4. Create a new database, for example:

```text
hackathon_admin
```

5. Use the default local MySQL settings:
   - Host: `localhost`
   - Port: `3306`
   - Username: `root`
   - Password: usually empty

6. Paste the connection string into your `.env` file:

```env
DATABASE_URL="mysql://root:@localhost:3306/hackathon_admin"
```

### Option C: Install and use MySQL Workbench

1. Download and install MySQL Workbench.
2. Start MySQL Server on your machine.
3. Open MySQL Workbench.
4. Create a new connection using:
   - Connection Name: `Local MySQL`
   - Hostname: `127.0.0.1` or `localhost`
   - Port: `3306`
   - Username: `root`
   - Password: your MySQL password

5. Connect to the database server.
6. In the SQL editor, run:

```sql
CREATE DATABASE hackathon_admin;
```

7. After the database is created, your Prisma URL will look like this:

```env
DATABASE_URL="mysql://root:YOUR_PASSWORD@localhost:3306/hackathon_admin"
```

### How to get the final Prisma link

The Prisma database link must follow this pattern:

```text
mysql://USERNAME:PASSWORD@HOST:PORT/DATABASE_NAME
```

So if:

- username is `root`
- password is `123456`
- host is `localhost`
- port is `3306`
- database name is `hackathon_admin`

then the final value is:

```env
DATABASE_URL="mysql://root:123456@localhost:3306/hackathon_admin"
```

Once that value is saved in your `.env` file, Prisma can connect successfully.

---

## 12. Frontend connection note

If you are also running the frontend, make sure the frontend is using the backend URL correctly. The default CORS origin in the backend is:

```env
CORS_ORIGIN=http://localhost:5173
```

So the frontend should usually run on port `5173`.
