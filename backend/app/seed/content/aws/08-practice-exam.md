# Practice Examination: Fundamentals of AWS

This practice paper follows the style of the AWS Certified Cloud Practitioner exam: multiple-choice questions with one correct answer unless stated otherwise. It covers Weeks 1 to 7. Answers and explanations follow the questions; attempt all questions before reading them.

## Section A: Cloud concepts

1. Which of the following is one of the six advantages of cloud computing described by AWS?
A. Trade variable expense for fixed expense. B. Stop guessing capacity. C. Increase time to market. D. Pay for capacity before you need it.

2. A company wants to pay only for the IT resources it uses, rather than buying servers up front. Which concept does this describe?
A. Capital expenditure. B. Economies of scale. C. Operational expenditure (pay-as-you-go). D. Fault tolerance.

3. Which Well-Architected Framework pillar focuses on recovering from failures and meeting demand?
A. Operational excellence. B. Reliability. C. Performance efficiency. D. Sustainability.

4. A web application is deployed with AWS Elastic Beanstalk. Which cloud service model is this closest to?
A. IaaS. B. PaaS. C. SaaS. D. On-premises.

## Section B: Global infrastructure

5. What is an Availability Zone?
A. A geographic area containing several Regions. B. One or more discrete data centres with redundant power and networking within a Region. C. A site used by CloudFront to cache content. D. A virtual network in AWS.

6. Which factor should usually take priority when choosing an AWS Region?
A. The Region with the most services. B. Data residency and compliance requirements. C. The cheapest Region. D. The Region closest to the AWS headquarters.

7. Which service uses edge locations to deliver content to users with low latency?
A. Amazon EC2. B. Amazon CloudFront. C. Amazon RDS. D. AWS Config.

## Section C: Security and compliance

8. Under the shared responsibility model, which is the customer's responsibility when using Amazon EC2?
A. Physical security of data centres. B. Patching the hypervisor. C. Patching the guest operating system. D. Replacing failed disks.

9. Which is the recommended way to give an application running on EC2 access to an S3 bucket?
A. Store access keys in the application's configuration file. B. Use the root user's access keys. C. Attach an IAM role to the instance. D. Make the bucket public.

10. An IAM policy allows `s3:*` on a bucket, and another attached policy explicitly denies `s3:DeleteObject` on the same bucket. Can the user delete objects?
A. Yes, because Allow is evaluated first. B. No, because an explicit Deny always overrides an Allow. C. Yes, because the user has full access. D. Only with MFA.

11. Which service lets you download AWS compliance reports such as SOC reports?
A. AWS Artifact. B. Amazon Inspector. C. AWS Config. D. Amazon Macie.

12. Which service provides intelligent threat detection by analysing CloudTrail events, VPC Flow Logs and DNS logs?
A. AWS Shield. B. Amazon GuardDuty. C. AWS WAF. D. AWS Trusted Advisor.

13. Which service protects all AWS customers from common DDoS attacks at no additional cost?
A. AWS Shield Standard. B. AWS Shield Advanced. C. AWS Firewall Manager. D. Amazon Detective.

## Section D: Technology and services

14. A batch job can be interrupted and restarted at any time. Which EC2 option is most cost-effective?
A. On-Demand Instances. B. Dedicated Hosts. C. Spot Instances. D. Reserved Instances.

15. Which service runs code in response to events without provisioning servers, for up to 15 minutes per invocation?
A. Amazon EC2. B. AWS Lambda. C. Amazon Lightsail. D. AWS Batch.

16. Which S3 storage class is the lowest-cost option for data accessed once or twice a year, where retrieval within 12 hours is acceptable?
A. S3 Standard. B. S3 Standard-IA. C. S3 Glacier Deep Archive. D. S3 One Zone-IA.

17. Which storage service can be mounted at the same time by many EC2 instances across multiple Availability Zones?
A. Amazon EBS. B. EC2 instance store. C. Amazon EFS. D. Amazon S3 Glacier.

18. An RDS database must keep running if an Availability Zone fails. What should be enabled?
A. Read replicas. B. Multi-AZ deployment. C. Amazon ElastiCache. D. Larger instance size.

19. Which database is a serverless NoSQL key-value database with single-digit-millisecond performance?
A. Amazon Redshift. B. Amazon Aurora. C. Amazon DynamoDB. D. Amazon Neptune.

20. Which statement about security groups is correct?
A. They are stateless. B. They support deny rules. C. They are stateful and support allow rules only. D. They apply at the subnet level.

21. A company needs a dedicated, private network connection from its data centre to AWS with consistent performance. Which service should it use?
A. AWS Site-to-Site VPN. B. AWS Direct Connect. C. Amazon Route 53. D. Internet gateway.

## Section E: Billing, pricing and support

22. Which tool estimates the cost of an architecture before it is deployed?
A. AWS Cost Explorer. B. AWS Budgets. C. AWS Pricing Calculator. D. AWS Cost and Usage Report.

23. Which service sends an alert when forecast monthly spending exceeds a set amount?
A. AWS Budgets. B. AWS Trusted Advisor. C. Amazon CloudWatch Logs. D. AWS Artifact.

24. Which service records which IAM user terminated an EC2 instance?
A. Amazon CloudWatch. B. AWS CloudTrail. C. AWS Config. D. AWS Health Dashboard.

25. Which support plan includes a designated Technical Account Manager?
A. Basic. B. Business Support+. C. Enterprise Support. D. All plans.

26. Which is generally free of charge?
A. Data transferred out of AWS to the internet. B. Data transferred into AWS from the internet. C. Data transferred between Regions. D. EBS snapshots.

## Answers and explanations

1. **B.** The six advantages include "stop guessing capacity". Option A reverses "trade fixed expense for variable expense".
2. **C.** Pay-as-you-go spending is operational expenditure. Buying servers up front is capital expenditure.
3. **B.** The Reliability pillar covers recovering from failure and meeting demand.
4. **B.** Elastic Beanstalk manages the platform; you supply the code. That is Platform as a Service.
5. **B.** An AZ is one or more discrete data centres within a Region. Option A reverses the relationship; C describes edge locations; D describes a VPC.
6. **B.** Legal and compliance requirements usually come first, before latency, service availability and price.
7. **B.** CloudFront caches content at edge locations.
8. **C.** The customer patches the guest OS on EC2. AWS handles physical security, the hypervisor and hardware.
9. **C.** An IAM role provides temporary credentials automatically; never embed long-term keys or use the root user.
10. **B.** An explicit Deny overrides any Allow.
11. **A.** AWS Artifact provides compliance reports and agreements.
12. **B.** GuardDuty is the threat-detection service.
13. **A.** Shield Standard is automatic and free for all customers; Shield Advanced is paid.
14. **C.** Spot Instances offer the deepest discount for interruptible workloads.
15. **B.** Lambda is event-driven serverless compute with a 15-minute maximum per invocation.
16. **C.** Glacier Deep Archive is the lowest-cost class, with retrieval within 12 hours.
17. **C.** EFS is a shared network file system across AZs. An EBS volume attaches to instances in a single AZ.
18. **B.** Multi-AZ keeps a synchronous standby in another AZ with automatic failover. Read replicas scale reads.
19. **C.** DynamoDB.
20. **C.** Security groups are stateful and support allow rules only; network ACLs are stateless, subnet-level and support deny rules.
21. **B.** Direct Connect is a dedicated private connection. Site-to-Site VPN runs over the public internet.
22. **C.** Pricing Calculator estimates future cost; Cost Explorer analyses past cost.
23. **A.** AWS Budgets sends alerts on actual or forecast spending.
24. **B.** CloudTrail records API calls, including who made them.
25. **C.** Enterprise Support (and Unified Operations) include a designated TAM.
26. **B.** Inbound data transfer from the internet is generally free.

## Short-answer practice

1. Explain the shared responsibility model using Amazon RDS as an example.
2. Design a highly available web application for a university portal using an Application Load Balancer, an Auto Scaling group, and RDS across two Availability Zones. Draw the VPC with public and private subnets.
3. A startup's AWS bill doubled last month. List the tools and steps you would use to find the cause and prevent it happening again.
4. Compare CloudWatch, CloudTrail and AWS Config, with one example question each one answers.
