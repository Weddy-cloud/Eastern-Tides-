# Week 5: Storage Services

## Learning outcomes

- Distinguish **object**, **block** and **file** storage, and map each to an AWS service.
- Describe Amazon S3 buckets, objects, durability, **storage classes**, **versioning** and **lifecycle policies**.
- Compare Amazon **EBS**, **EC2 instance store**, Amazon **EFS** and Amazon **FSx**.
- Describe hybrid and data-transfer services: **AWS Storage Gateway**, **AWS DataSync** and the **AWS Snow Family**.
- Explain the purpose of **AWS Backup**.

## 1. Three kinds of storage

| Kind | How data is addressed | AWS service | Typical use |
|---|---|---|---|
| **Object** | Whole objects identified by a key, accessed over HTTP APIs | **Amazon S3** | Files, images, backups, data lakes, static websites |
| **Block** | Fixed-size blocks presented as a raw disk to one server | **Amazon EBS**, instance store | OS boot volumes, databases on EC2 |
| **File** | Hierarchical folders shared by many servers over a network protocol (NFS, SMB) | **Amazon EFS**, **Amazon FSx** | Shared content, home directories, lift-and-shift applications |

Updating one byte of an object in S3 means rewriting the whole object; updating one byte on a block device rewrites just that block. This is why databases use block storage, while S3 suits write-once, read-many data.

## 2. Amazon S3

**Amazon Simple Storage Service (S3)** is object storage with virtually unlimited capacity.

- Data is stored as **objects** in **buckets**. An object is the data plus metadata, identified by a **key** (such as `dnet101/week1/notes.pdf`). A single object can be up to 5 TB.
- Bucket names are **globally unique** across all AWS accounts, but each bucket is created in a specific Region, and data stays in that Region unless you replicate it.
- S3 is designed for **99.999999999% (11 nines) durability**: objects are stored redundantly across multiple devices and at least three Availability Zones for most storage classes. Durability (not losing data) is different from **availability** (being able to access it right now), which varies by storage class.

### Security

- New buckets **block all public access** by default and **encrypt** new objects at rest by default. Keep Block Public Access on unless you deliberately host public content.
- Control access with **IAM policies**, **bucket policies** (resource-based JSON policies) and **pre-signed URLs** that grant time-limited access to a single object.
- Enable **S3 Object Lock** for write-once-read-many (WORM) retention when regulations require records to be unmodifiable.

### Versioning and lifecycle

- **Versioning** keeps every version of an object, so overwritten or deleted objects can be recovered. Deleting a versioned object adds a delete marker rather than destroying data.
- **Lifecycle policies** move objects to cheaper storage classes or delete them automatically after a period, for example "move to Standard-IA after 30 days, Glacier Flexible Retrieval after 90 days, delete after 7 years".
- **Replication** copies objects to another bucket in the same Region (SRR) or another Region (CRR), for compliance, lower latency or disaster recovery.

### Storage classes

| Class | Use when | Notes |
|---|---|---|
| **S3 Standard** | Frequently accessed data | Low latency, high throughput, stored across at least 3 AZs |
| **S3 Intelligent-Tiering** | Access patterns are unknown or change | Automatically moves objects between access tiers; small monitoring fee per object, no retrieval fees |
| **S3 Standard-Infrequent Access (Standard-IA)** | Accessed less often but needs fast access when requested | Lower storage price, per-GB retrieval fee |
| **S3 One Zone-IA** | Infrequent, re-creatable data | Stored in a single AZ, so cheaper but lost if that AZ is destroyed |
| **S3 Express One Zone** | Highest-performance, latency-sensitive workloads | Single AZ, single-digit-millisecond access |
| **S3 Glacier Instant Retrieval** | Archive accessed about once a quarter, needing milliseconds | |
| **S3 Glacier Flexible Retrieval** | Archive where minutes to hours of retrieval time is acceptable | |
| **S3 Glacier Deep Archive** | Long-term archive, accessed once or twice a year | **Lowest cost**; retrieval within 12 hours (bulk up to 48 hours) |

Exam pattern: the lower the storage price, the higher the retrieval cost or delay. Match the class to how often and how fast data must be read.

### Static websites

An S3 bucket can host a **static website** (HTML, CSS, JavaScript, images). Put **Amazon CloudFront** in front of it for HTTPS on a custom domain, caching at edge locations and lower cost.

## 3. Amazon EBS

**Amazon Elastic Block Store (EBS)** provides persistent block storage volumes for EC2.

- A volume lives in **one Availability Zone** and attaches to instances in that AZ. It is replicated within the AZ for durability.
- Data **persists independently** of the instance: stopping (and, if configured, terminating) the instance keeps the volume.
- **Volume types**: General Purpose SSD (`gp3`, the default for most workloads), Provisioned IOPS SSD (`io2`, for demanding databases), and Throughput Optimized and Cold HDD (`st1`, `sc1`, for large sequential workloads at lower cost).
- **Snapshots** are point-in-time, incremental backups stored in S3 (managed by AWS). They can be copied to other Regions and used to create new volumes, including in a different AZ.
- EBS volumes can be **encrypted** with KMS keys.

## 4. EC2 instance store

Some instance types include an **instance store**: disks physically attached to the host computer. They are very fast but **temporary**: data is lost when the instance is stopped, hibernated or terminated, or if the underlying disk fails. Use instance store only for buffers, caches and scratch data that can be re-created.

## 5. Shared file storage

- **Amazon Elastic File System (EFS)**: a fully managed, elastic **NFS** file system for Linux. Thousands of EC2 instances, containers and Lambda functions across multiple AZs can mount it at once. It grows and shrinks automatically, and you pay for the storage used. Infrequent Access and Archive classes reduce cost for cold files.
- **Amazon FSx**: fully managed third-party file systems: **FSx for Windows File Server** (SMB, Active Directory integration), **FSx for Lustre** (high-performance computing and machine learning), **FSx for NetApp ONTAP** and **FSx for OpenZFS**.

EBS versus EFS is a common comparison: EBS is a disk for **one instance in one AZ**; EFS is a network file system shared by **many instances across AZs**.

## 6. Hybrid storage and data transfer

- **AWS Storage Gateway**: connects on-premises applications to cloud storage. File Gateway presents S3 as a network file share; Volume Gateway presents block volumes backed by S3 snapshots; Tape Gateway replaces physical tape libraries with virtual tapes in S3 Glacier.
- **AWS DataSync**: automates and accelerates online data transfer between on-premises storage and AWS storage services.
- **AWS Snow Family**: physical, rugged devices shipped to your site for **offline** data transfer when moving large amounts of data over the network would take too long or cost too much, or for edge computing in disconnected locations. Check the current device line-up in the AWS documentation, as the family has changed over time.
- **AWS Transfer Family**: managed SFTP, FTPS and FTP endpoints backed by S3 or EFS.

## 7. AWS Backup

**AWS Backup** centrally manages and automates backups across services such as EBS, EFS, RDS, DynamoDB, FSx and S3, using **backup plans** (schedule and retention) and supporting cross-Region and cross-account copies. A backup that is never tested is not a backup: test restores regularly.

## Summary

- Object (S3), block (EBS, instance store) and file (EFS, FSx) storage serve different needs.
- S3: buckets and objects, 11 nines of durability, private and encrypted by default; storage classes trade storage price against retrieval cost and speed.
- Versioning protects against accidental deletion; lifecycle policies automate tiering and expiry.
- EBS volumes persist and live in one AZ; snapshots back them up. Instance store is temporary.
- Storage Gateway and DataSync link on-premises and AWS; Snow devices move data offline.

## Further reading

- AWS documentation: "What is Amazon S3?", "Amazon S3 storage classes", "Amazon EBS volume types", and "What is Amazon EFS?".
