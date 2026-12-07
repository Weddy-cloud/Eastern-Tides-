# Week 2: AWS Global Infrastructure and Ways to Use AWS

## Learning outcomes

- Describe **Regions**, **Availability Zones**, **edge locations**, **Local Zones** and **Wavelength Zones**.
- Explain the factors for choosing a Region.
- Design for high availability using multiple Availability Zones.
- Interact with AWS through the **Management Console**, the **CLI**, the **SDKs** and **infrastructure as code**.
- Describe the purpose of AWS CloudFormation and AWS CDK.

## 1. Regions

An **AWS Region** is a separate geographic area, such as Europe (Ireland) `eu-west-1`, US East (N. Virginia) `us-east-1`, or Africa (Cape Town) `af-south-1`. Each Region is fully isolated from the others: a failure in one Region does not affect another, and **data does not leave a Region unless you explicitly move or replicate it**. AWS operates dozens of Regions worldwide and adds new ones regularly; check the AWS global infrastructure page for the current list.

Most services are **Regional**: an EC2 instance or RDS database lives in one Region, and the console shows resources for the Region you have selected. A few services are **global**, such as AWS Identity and Access Management (IAM), Amazon Route 53 and Amazon CloudFront.

### Choosing a Region

Consider four factors:

1. **Compliance and data governance**: laws or contracts may require data to stay in a particular country or jurisdiction. This usually overrides the other factors.
2. **Proximity to customers (latency)**: a Region close to your users gives faster responses. A Ghanaian e-commerce site may prefer a Region in Africa or Europe over one in the United States.
3. **Service availability**: not every service or feature is available in every Region, especially newer services.
4. **Pricing**: prices vary between Regions, because of differences in local costs such as power, land and taxes.

## 2. Availability Zones

Each Region consists of multiple, isolated **Availability Zones (AZs)**, at least three in most Regions. An AZ is one or more discrete data centres with redundant power, networking and connectivity. AZs within a Region are physically separated by a meaningful distance (many kilometres) so that a flood, fire or power failure is unlikely to affect more than one, yet they are close enough and linked with high-bandwidth, low-latency private fibre to allow synchronous replication. AZ names look like `eu-west-1a`, `eu-west-1b`.

**Best practice: run production workloads in at least two Availability Zones.** If one AZ fails, the application continues in the others. For example:

- Place EC2 instances in several AZs behind an **Elastic Load Balancer**, managed by an Auto Scaling group.
- Use **Amazon RDS Multi-AZ**, which keeps a standby copy of the database in another AZ and fails over automatically.

Many managed services are automatically multi-AZ: Amazon S3 Standard stores data across at least three AZs, and Amazon DynamoDB replicates across three AZs.

## 3. Edge locations and Regional edge caches

**Edge locations** are sites in many more cities than Regions. They run:

- **Amazon CloudFront**, the content delivery network (CDN), which caches copies of content close to users to reduce latency.
- **Amazon Route 53**, the DNS service, which answers DNS queries from the nearest location.
- **AWS Global Accelerator**, which routes traffic onto the AWS private global network as close to users as possible.
- **AWS Shield** and **AWS WAF** protection at the edge.

There are hundreds of edge locations, far more than Regions, because content delivery benefits from being as close to users as possible.

## 4. Extending the infrastructure

- **Local Zones** place compute, storage and database services close to large population and industry centres, for single-digit-millisecond latency (for example, video rendering or real-time gaming). A Local Zone is an extension of a parent Region.
- **Wavelength Zones** embed AWS compute and storage inside telecommunication providers' 5G networks, for ultra-low-latency mobile applications.
- **AWS Outposts** brings AWS-managed infrastructure into your own data centre for workloads that must stay on-premises but should use the same AWS APIs and tools.

## 5. Ways to interact with AWS

Every action in AWS is ultimately an **API call**. There are several ways to make those calls:

- **AWS Management Console**: a web interface. Good for learning, exploring and one-off tasks. There is also a mobile app for monitoring.
- **AWS Command Line Interface (CLI)**: control services from a terminal, and automate tasks with scripts:

```
aws configure                                  # set access keys and default Region
aws s3 ls                                      # list S3 buckets
aws s3 cp notes.pdf s3://my-course-bucket/     # upload a file
aws ec2 describe-instances --region eu-west-1
```

- **AWS SDKs**: libraries for programming languages including Python (Boto3), JavaScript, Java, .NET, Go and others, so applications can call AWS services directly.
- **AWS CloudShell**: a browser-based shell inside the console with the CLI preinstalled and already authenticated.

Prefer temporary credentials (IAM roles, IAM Identity Center) over long-term access keys wherever possible (see Week 3).

## 6. Infrastructure as code

**Infrastructure as code (IaC)** means defining infrastructure in text files that are version-controlled, reviewed and deployed automatically, instead of clicking through the console. Benefits: repeatable environments (development, test and production are identical), fewer manual errors, change history and easy rollback.

- **AWS CloudFormation**: describe resources in a JSON or YAML **template**; CloudFormation creates, updates and deletes them together as a **stack**, in the right order, and rolls back if something fails. It is free; you pay only for the resources it creates.

```
Resources:
  CourseBucket:
    Type: AWS::S3::Bucket
    Properties:
      VersioningConfiguration:
        Status: Enabled
```

- **AWS Cloud Development Kit (CDK)**: define infrastructure in a programming language (TypeScript, Python, Java, C#, Go). The CDK generates CloudFormation templates.
- Third-party tools such as **Terraform** are also widely used with AWS.

## 7. Other deployment helpers

- **AWS Elastic Beanstalk**: upload application code and Beanstalk provisions and manages the EC2 instances, load balancer, Auto Scaling and monitoring for you (a PaaS experience). You keep full access to the underlying resources.
- **AWS Systems Manager**: view and control infrastructure at scale, such as patching servers, running commands across fleets, and storing configuration in **Parameter Store**.

## Summary

- Regions are isolated geographic areas; choose by compliance, latency, service availability and price.
- Each Region has multiple Availability Zones; deploy across at least two for high availability.
- Edge locations power CloudFront, Route 53 and Global Accelerator close to users.
- Use the console to learn, the CLI and SDKs to automate, and CloudFormation or the CDK for infrastructure as code.

## Further reading

- AWS documentation: "Regions and Availability Zones" and "AWS global infrastructure".
- AWS CloudFormation User Guide: "What is AWS CloudFormation?"
