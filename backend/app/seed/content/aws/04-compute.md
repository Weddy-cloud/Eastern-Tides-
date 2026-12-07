# Week 4: Compute Services

## Learning outcomes

- Launch and describe an **Amazon EC2** instance: AMI, instance type, storage, security group and key pair.
- Choose an EC2 **instance family** for a workload.
- Compare EC2 **pricing options**: On-Demand, Savings Plans, Reserved Instances, Spot Instances and Dedicated Hosts.
- Explain how **Elastic Load Balancing** and **EC2 Auto Scaling** provide high availability and elasticity.
- Describe serverless and container compute: **AWS Lambda**, **Amazon ECS**, **Amazon EKS** and **AWS Fargate**.

## 1. Amazon EC2

**Amazon Elastic Compute Cloud (EC2)** provides resizable virtual servers, called **instances**, in the cloud. It is AWS's core IaaS service: you choose the operating system and software and have full control (including administrator or root access), and you pay for the time the instance runs.

Launching an instance involves:

1. **Amazon Machine Image (AMI)**: the template containing the operating system and optional preinstalled software (for example Amazon Linux, Ubuntu or Windows Server). You can create your own AMIs to launch identical, preconfigured servers.
2. **Instance type**: the combination of CPU, memory, storage and networking capacity.
3. **Network settings**: the VPC and subnet, and a **security group** (a virtual firewall) controlling inbound and outbound traffic.
4. **Storage**: usually an **Amazon EBS** volume as the root disk (Week 5).
5. **Key pair**: used to connect securely with SSH (Linux) or to decrypt the Windows administrator password. **AWS Systems Manager Session Manager** and **EC2 Instance Connect** offer access without managing SSH keys.
6. **IAM role (instance profile)**: gives software on the instance temporary credentials to call other AWS services.
7. **User data**: a script that runs at first boot, for example to install a web server.

Instance states: pending, running, stopping, stopped, terminated. You are charged for compute while an instance is running; a stopped instance does not incur compute charges, but its EBS volumes are still billed. Terminating an instance deletes it permanently.

## 2. Instance families

Instance types are named like `m7g.large`: the **family** (`m`), **generation** (`7`), optional attributes (`g` = AWS Graviton processor) and **size** (`large`).

| Family | Optimised for | Example workloads |
|---|---|---|
| **General purpose** (M, T) | Balance of compute, memory and networking | Web servers, code repositories, small databases. T instances are **burstable**: low baseline CPU with credits to burst |
| **Compute optimised** (C) | High-performance processors | Batch processing, scientific modelling, game servers, media transcoding |
| **Memory optimised** (R, X) | Large data sets in memory | In-memory databases and caches, real-time big data analytics |
| **Accelerated computing** (P, G, Inf, Trn) | GPUs or custom chips | Machine learning training and inference, graphics rendering |
| **Storage optimised** (I, D) | High, sequential read/write to local storage | Data warehousing, distributed file systems, high-transaction databases |

**AWS Graviton** processors (ARM-based, designed by AWS) typically offer better price-performance than comparable x86 instances for many workloads.

## 3. EC2 pricing options

| Option | How it works | Best for |
|---|---|---|
| **On-Demand** | Pay by the second (Linux) or hour with no commitment | Short-term, unpredictable workloads; development and testing; trying things out |
| **Savings Plans** | Commit to a consistent amount of compute usage (in $/hour) for 1 or 3 years, for a large discount. **Compute Savings Plans** also apply to Fargate and Lambda and across instance families and Regions | Steady workloads where you want flexibility |
| **Reserved Instances (RIs)** | Commit to a specific instance configuration in a Region for 1 or 3 years, for a large discount. Pay all upfront, partial upfront or no upfront | Steady, predictable workloads such as a production database |
| **Spot Instances** | Use spare EC2 capacity at up to 90% off On-Demand. AWS can **reclaim** the instance with a **two-minute warning** | Fault-tolerant, flexible, interruptible work: batch jobs, data analysis, CI builds, image rendering |
| **Dedicated Hosts** | A physical server fully dedicated to you | Server-bound software licences (bring your own licence), strict compliance |
| **Dedicated Instances** | Instances on hardware dedicated to your account | Isolation requirements without managing the host |

Exam pattern: "the workload can be interrupted" points to **Spot**; "steady state for three years" points to **Savings Plans or Reserved Instances**; "unpredictable, short-term, cannot be interrupted" points to **On-Demand**; "existing per-socket software licences" points to **Dedicated Hosts**.

## 4. Elastic Load Balancing

**Elastic Load Balancing (ELB)** automatically distributes incoming traffic across multiple targets (EC2 instances, containers, IP addresses, Lambda functions) in multiple Availability Zones. It performs **health checks** and stops sending traffic to unhealthy targets. ELB is a managed, Regional service that scales automatically.

- **Application Load Balancer (ALB)**: layer 7 (HTTP/HTTPS). Routes by URL path, host name or headers, so one ALB can serve `/api` from one group of servers and `/images` from another. Integrates with AWS WAF.
- **Network Load Balancer (NLB)**: layer 4 (TCP/UDP/TLS). Handles millions of requests per second with very low latency; supports static IP addresses.
- **Gateway Load Balancer (GWLB)**: deploys and scales third-party virtual network appliances such as firewalls.

## 5. Amazon EC2 Auto Scaling

**EC2 Auto Scaling** automatically adds or removes instances to match demand, providing **elasticity** and replacing unhealthy instances to maintain availability. An **Auto Scaling group** has a **minimum**, **desired** and **maximum** capacity and a launch template that describes the instances to start.

Scaling approaches:

- **Dynamic scaling**: respond to changing demand, for example **target tracking** ("keep average CPU at 50%").
- **Scheduled scaling**: scale at known times, for example before 8 a.m. on weekdays when a lecture portal gets busy.
- **Predictive scaling**: use machine learning on past traffic to scale in advance of forecast demand.

The classic highly available web tier is an **ALB in front of an Auto Scaling group spread across at least two AZs**.

## 6. Serverless compute: AWS Lambda

**AWS Lambda** runs your code in response to **events** without provisioning or managing servers. You upload a function (in Python, Node.js, Java, .NET, Go, Ruby or a container image), and Lambda runs it when triggered:

- an HTTP request through **Amazon API Gateway** or a function URL;
- a file uploaded to an S3 bucket;
- a message on an **Amazon SQS** queue or an event from **Amazon EventBridge**;
- a change in a DynamoDB table;
- a schedule.

Lambda scales automatically from zero to thousands of concurrent executions. You pay for the number of requests and the compute time (duration multiplied by allocated memory), so **idle functions cost nothing**. A single invocation can run for at most **15 minutes**, which makes Lambda suitable for short, event-driven tasks rather than long-running processes.

## 7. Containers

A **container** packages an application and its dependencies so it runs the same way everywhere. AWS offers:

- **Amazon Elastic Container Registry (ECR)**: a private registry for container images.
- **Amazon Elastic Container Service (ECS)**: AWS's own container orchestration service; simple and deeply integrated with AWS.
- **Amazon Elastic Kubernetes Service (EKS)**: managed **Kubernetes**, for teams that use Kubernetes tools or run across multiple environments.
- **AWS Fargate**: a **serverless compute engine for containers** that works with both ECS and EKS. You define CPU and memory per task and never manage the EC2 instances underneath.

Choosing: ECS or EKS decides **how containers are orchestrated**; EC2 or Fargate decides **where they run** (servers you manage, or serverless).

## 8. Other compute options

- **AWS Elastic Beanstalk**: deploy web applications by uploading code; Beanstalk handles capacity, load balancing, scaling and health monitoring.
- **Amazon Lightsail**: simple virtual private servers with predictable monthly pricing, for small websites and simple applications.
- **AWS Batch**: runs batch computing jobs at any scale, choosing the optimal compute resources.
- **AWS Outposts**: AWS compute on-premises (Week 2).

## Summary

- EC2 gives full control of virtual servers: pick an AMI, instance type, security group, storage and IAM role.
- Match instance families to workloads; consider Graviton for price-performance.
- On-Demand for flexibility, Savings Plans or RIs for steady usage, Spot for interruptible work, Dedicated Hosts for licensing.
- ALB plus an Auto Scaling group across multiple AZs is the standard highly available, elastic design.
- Lambda runs event-driven code without servers (up to 15 minutes per invocation); Fargate runs containers without servers.

## Further reading

- AWS documentation: "What is Amazon EC2?", "Amazon EC2 pricing", "What is Elastic Load Balancing?", and "What is AWS Lambda?".
