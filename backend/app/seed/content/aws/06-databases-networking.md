# Week 6: Databases and Networking

## Learning outcomes

- Compare relational and non-relational databases and choose an AWS database service for a workload.
- Describe Amazon RDS **Multi-AZ** deployments and **read replicas**, and Amazon Aurora.
- Describe Amazon **DynamoDB**, **ElastiCache**, **Redshift** and purpose-built databases.
- Explain the parts of an **Amazon VPC**: subnets, route tables, internet gateways and NAT gateways.
- Compare **security groups** and **network ACLs**.
- Describe **Route 53**, **CloudFront**, **Site-to-Site VPN** and **Direct Connect**.

## Part A: Databases

### 1. Managed databases

Running a database yourself on EC2 means you handle installation, patching, backups, replication and scaling. **Managed** database services hand most of that work to AWS, leaving you to focus on schema design, queries and access control.

### 2. Amazon RDS

**Amazon Relational Database Service (RDS)** runs managed relational databases: **MySQL**, **PostgreSQL**, **MariaDB**, **Oracle**, **Microsoft SQL Server**, **IBM Db2** and **Amazon Aurora**. AWS handles provisioning, OS and engine patching, automated backups with **point-in-time recovery**, and monitoring.

- **Multi-AZ deployment**: RDS keeps a **synchronous standby** in a different Availability Zone. If the primary fails, RDS fails over to the standby automatically, and the database endpoint stays the same. Purpose: **high availability**.
- **Read replicas**: **asynchronous** copies that serve **read-only** queries, in the same or another Region. Purpose: **scaling reads** (for example, reporting queries) and cross-Region disaster recovery.

Exam pattern: "survive an AZ failure" points to Multi-AZ; "improve read performance" points to read replicas.

### 3. Amazon Aurora

**Amazon Aurora** is a cloud-native relational database compatible with **MySQL** and **PostgreSQL**, with higher performance than standard engines on comparable hardware. Its storage automatically grows and keeps **six copies of data across three AZs**. **Aurora Serverless** scales capacity automatically with demand, and **Aurora Global Database** spans Regions.

### 4. Amazon DynamoDB

**Amazon DynamoDB** is a fully managed, **serverless NoSQL key-value and document database** with single-digit-millisecond performance at any scale. There are no servers or database engines to manage.

- Data lives in **tables** of **items** (rows) with **attributes**; each item is identified by a **primary key**. There is no fixed schema beyond the key.
- Capacity modes: **on-demand** (pay per request, ideal for unpredictable traffic) and **provisioned** (set read and write capacity, optionally with auto scaling).
- **Global tables** replicate across Regions for multi-Region, active-active applications. **DynamoDB Accelerator (DAX)** is an in-memory cache for microsecond reads.

Choose DynamoDB for very high request rates with simple, known access patterns (user sessions, shopping carts, gaming leaderboards, IoT data). Choose a relational database when you need complex joins, ad hoc queries and multi-table transactions over a structured schema.

### 5. Other purpose-built databases

| Service | Type | Use for |
|---|---|---|
| **Amazon ElastiCache** | In-memory cache (Valkey, Redis OSS, Memcached) | Caching query results and sessions to reduce database load and latency |
| **Amazon MemoryDB** | Durable in-memory database | Ultra-fast primary database with durability |
| **Amazon Redshift** | Data warehouse (columnar) | Analytics and business intelligence over large structured data sets (OLAP) |
| **Amazon DocumentDB** | Document database (MongoDB-compatible) | JSON document workloads |
| **Amazon Neptune** | Graph database | Social networks, recommendation engines, fraud detection |
| **Amazon Keyspaces** | Apache Cassandra-compatible | Wide-column workloads |
| **Amazon Timestream** | Time-series | IoT sensor and operational metrics |

Relational databases such as RDS serve **online transaction processing (OLTP)**: many small reads and writes. Redshift serves **online analytical processing (OLAP)**: large scans and aggregations.

**AWS Database Migration Service (DMS)** migrates databases to AWS with minimal downtime, between the same engine or different engines. The **AWS Schema Conversion Tool (SCT)** converts schemas between engines (for example Oracle to PostgreSQL).

## Part B: Networking

### 6. Amazon VPC

An **Amazon Virtual Private Cloud (VPC)** is a logically isolated private network in the AWS cloud, in one Region, where you launch resources. You choose its IP address range (CIDR block, for example `10.0.0.0/16`).

- **Subnets** divide a VPC; each subnet lives in **one Availability Zone**.
  - A **public subnet** has a route to an **internet gateway**; resources with public IP addresses can be reached from the internet (for example, load balancers).
  - A **private subnet** has no direct route from the internet (for example, application servers and databases).
- **Route tables** control where traffic from each subnet is directed.
- An **internet gateway (IGW)** connects a VPC to the internet.
- A **NAT gateway** in a public subnet lets instances in private subnets make **outbound** connections (for example, to download updates) while blocking **inbound** connections from the internet.
- **VPC endpoints** let resources reach AWS services such as S3 and DynamoDB privately, without going over the internet.
- **VPC peering** connects two VPCs; **AWS Transit Gateway** connects many VPCs and on-premises networks through a central hub.

A standard secure web application: ALB in public subnets across two AZs, application servers in private subnets, and an RDS Multi-AZ database in separate private subnets.

### 7. Security groups and network ACLs

| | **Security group** | **Network ACL** |
|---|---|---|
| Applies to | Instance (elastic network interface) | Subnet |
| State | **Stateful**: return traffic is allowed automatically | **Stateless**: return traffic must be allowed explicitly |
| Rules | **Allow rules only** | Allow **and deny** rules |
| Evaluation | All rules evaluated together | Rules evaluated in number order; first match wins |
| Default | Denies all inbound, allows all outbound | Default NACL allows all traffic in both directions |

Security groups are the main tool. A useful pattern is to reference security groups in rules: the database security group allows port 5432 **only from the application servers' security group**, rather than from IP ranges. Network ACLs add a coarse, subnet-level layer, for example to block a malicious IP range.

### 8. DNS and content delivery

- **Amazon Route 53** is a highly available, scalable **DNS** service and domain registrar. Routing policies include simple, weighted (split traffic, for example 90/10 for testing), latency-based, failover (with health checks), geolocation and geoproximity.
- **Amazon CloudFront** is a **content delivery network (CDN)** that caches content at edge locations worldwide, reducing latency for users and load on the origin (S3, an ALB or any HTTP server). It provides HTTPS, integrates with AWS WAF and Shield, and can run code at the edge.
- **AWS Global Accelerator** uses the AWS global network and static anycast IP addresses to improve the availability and performance of TCP and UDP applications.

### 9. Connecting on-premises networks

- **AWS Site-to-Site VPN**: an **encrypted** tunnel over the **public internet** between your network and a VPC. Quick and cheap to set up, but performance depends on the internet.
- **AWS Client VPN**: lets individual users connect securely to AWS and on-premises networks.
- **AWS Direct Connect**: a **dedicated private network connection** from your premises to AWS. It provides more consistent performance, higher bandwidth and can lower data transfer costs, but takes longer to provision. Traffic is private but not encrypted by default; combine it with a VPN for encryption.

## Summary

- RDS: managed relational databases; Multi-AZ for availability, read replicas for read scaling. Aurora: cloud-native, MySQL/PostgreSQL-compatible.
- DynamoDB: serverless NoSQL with millisecond latency at any scale. Redshift: data warehousing. ElastiCache: caching.
- A VPC contains subnets in AZs; public subnets route to an internet gateway; NAT gateways give private subnets outbound access.
- Security groups are stateful and allow-only at the instance level; NACLs are stateless with allow and deny at the subnet level.
- Route 53 for DNS, CloudFront for CDN, VPN over the internet or Direct Connect for a private line.

## Further reading

- AWS documentation: "What is Amazon RDS?", "What is Amazon DynamoDB?", "What is Amazon VPC?", and "Compare security groups and network ACLs".
