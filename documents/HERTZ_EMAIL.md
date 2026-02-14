# Server Setup Information

Accounts on the software engineering test and prod servers are now setup and ready to go.

As is the common real-world practice, this class has separate test and prod machines.

You will use your **UBIT username (murray87) and password** to log in to these servers.

Both servers are also behind UB's firewall. To access either server, you must either be on the campus network or use the UB VPN. Even if you are only trying to view webpages, you must be on campus or use the VPN.

## Test Server: Aptitude

The test machine is **aptitude.cse.buffalo.edu**. This should be the server updated and within a sprint.

Server-based task tests need to be written for aptitude. For these tests, your team has a shared folder on aptitude. The shared space on aptitude is the following directory:

```
/data/web/CSE442/2026-Spring/cse-442b/
```

> **Note:** You must include the leading slash to get to the folder as this is an absolute file path.

Any files you upload to that directory can be accessed at the following URL:

**https://aptitude.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/**

## Production Server: Cattle

The prod machine is **cattle.cse.buffalo.edu**. This holds your latest release and is updated only at the end of a sprint.

Acceptance tests must be written for cattle. Since this has your team's released code your team shares a folder on cattle. Your folder on cattle will be the following directory:

```
/data/web/CSE442/2026-Spring/cse-442b/
```

> **Note:** You must include the leading slash to get to the folder as this is an absolute file path.

Any files you upload to that directory can be accessed at the following URL:

**https://cattle.cse.buffalo.edu/CSE442/2026-Spring/cse-442b/**

## Database Access

Database access has also been setup. Both cattle and aptitude run a MySQL server. As above, your team shares a database on each of aptitude and cattle.

### MySQL Credentials

- **Login:** Use your UBIT username (murray87)
- **Password:** Your 8-DIGIT PERSON NUMBER
- **Hostname:** `localhost` (when connecting your PHP code to MySQL on these servers)
- **Database name:** `cse442_2026_spring_team_b_db`

> This connects to the database on the machine running that code.

### PhpMyAdmin

For setting up your and reviewing your database, I highly recommend using PhpMyAdmin. This provides an easy-to-use GUI front-end to setup and review your database.

- **Aptitude PhpMyAdmin:** https://aptitude.cse.buffalo.edu/phpmyadmin/
- **Cattle PhpMyAdmin:** https://cattle.cse.buffalo.edu/phpmyadmin/

## Additional Resources

Many more resources and links can be found in the pinned posts on Piazza. If you have questions concerns or issues, please ask.
