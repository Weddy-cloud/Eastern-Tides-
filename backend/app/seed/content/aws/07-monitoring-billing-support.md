# Week 7: Monitoring, Governance, Pricing and Support

## Learning outcomes

- Distinguish **Amazon CloudWatch**, **AWS CloudTrail** and **AWS Config**.
- Describe **AWS Trusted Advisor** and its check categories.
- Explain the AWS pricing fundamentals and the main ways to reduce cost.
- Use **AWS Pricing Calculator**, **AWS Budgets**, **AWS Cost Explorer**, cost allocation **tags** and **consolidated billing**.
- Describe the AWS **Free Tier** for new accounts.
- Compare the current **AWS Support plans** and know where else to get help.

## Part A: Monitoring and governance

### 1. Amazon CloudWatch: "How is my system performing?"

**Amazon CloudWatch** monitors resources and applications in real time.

- **Metrics**: numeric time series such as EC2 CPU utilisation, request counts or custom application metrics.
- **Alarms**: watch a metric and act when it crosses a threshold, such as sending a notification through **Amazon SNS**, triggering Auto Scaling, or stopping an instance.
- **Logs**: collect, search and retain log files from applications and services (**CloudWatch Logs** and **Logs Insights** queries).
- **Dashboards**: visualise metrics in one place.

### 2. AWS CloudTrail: "Who did what, when, and from where?"

**AWS CloudTrail** records **API calls** made in your account, whether from the console, CLI, SDKs or other AWS services. Each event records the identity of the caller, the time, the source IP address, the action and the resources involved. CloudTrail is essential for **security analysis, auditing and troubleshooting**: for example, finding who deleted an S3 bucket or changed a security group. Event history keeps the last 90 days of management events; create a **trail** to store events in S3 for longer.

### 3. AWS Config: "How is my resource configured, and is it compliant?"

**AWS Config** records the **configuration** of your resources over time and evaluates them against **rules** (for example, "all EBS volumes must be encrypted" or "no security group may allow SSH from 0.0.0.0/0"). It shows how a resource's configuration has changed and flags non-compliant resources.

Exam pattern: performance and logs means **CloudWatch**; API activity and auditing means **CloudTrail**; configuration history and compliance rules means **Config**.

### 4. AWS Trusted Advisor

**AWS Trusted Advisor** inspects your account and recommends improvements based on AWS best practices, in these categories:

1. **Cost optimization**: such as idle load balancers or under-used EC2 instances.
2. **Performance**: such as over-used instances.
3. **Security**: such as root MFA not enabled, or security groups open to the world.
4. **Fault tolerance**: such as RDS without Multi-AZ, or EBS volumes without recent snapshots.
5. **Service limits (quotas)**: usage approaching a service quota.
6. **Operational excellence**: such as missing logging configuration.

All customers get a set of core security and service quota checks. The **full set of checks** requires a paid support plan.

### 5. Other management tools

- **AWS Health Dashboard**: shows events and scheduled changes that may affect **your** resources (account-specific), plus the general status of AWS services.
- **AWS Organizations** with consolidated billing (Week 3) and **AWS Control Tower** for multi-account governance.
- **AWS Service Catalog**: lets administrators publish approved products (such as preconfigured CloudFormation stacks) for users to deploy.
- **AWS License Manager**: tracks software licences.
- **AWS Compute Optimizer**: recommends optimal instance types and sizes based on actual usage.

## Part B: Pricing and billing

### 6. Pricing fundamentals

AWS pricing has three main drivers:

1. **Compute**: priced by time (per second or hour) or per request and duration.
2. **Storage**: priced per GB per month, varying by storage class.
3. **Outbound data transfer**: data transferred **out** of AWS to the internet is charged per GB. **Inbound** data transfer from the internet is generally **free**. Transfer between AWS Regions, and in some cases between Availability Zones, is also charged.

Pricing principles:

- **Pay as you go**: no long-term contracts or upfront commitment required.
- **Save when you commit**: Savings Plans and Reserved Instances give large discounts for 1- or 3-year commitments.
- **Pay less by using more**: volume-based tiered pricing, for example per-GB S3 prices fall as usage grows.

Many services have no charge of their own; you pay only for the resources they create. Examples include **IAM**, **AWS CloudFormation**, **AWS Elastic Beanstalk**, **EC2 Auto Scaling** and **AWS Organizations**.

### 7. Cost management tools

- **AWS Pricing Calculator**: estimate the cost of a planned architecture **before** you build it.
- **AWS Billing and Cost Management console**: view bills, payment methods and invoices.
- **AWS Cost Explorer**: visualise and analyse **past** spending and usage, filter by service, account or tag, and see forecasts and Savings Plans recommendations.
- **AWS Budgets**: set custom cost or usage budgets and receive **alerts** when actual or forecast spending exceeds them. Budgets can also trigger actions, such as applying a restrictive IAM policy.
- **AWS Cost Anomaly Detection**: uses machine learning to detect unusual spending.
- **AWS Cost and Usage Reports (CUR)**: the most detailed billing data, delivered to S3 for analysis.
- **Cost allocation tags**: key-value labels (such as `Project=EasternTides` or `Department=CS`) that, once activated, let you break down costs in Cost Explorer and reports.
- **Consolidated billing** in AWS Organizations: one bill for all accounts, with usage combined to reach volume discount tiers sooner. Discounts from Savings Plans and Reserved Instances can be shared across accounts.

Exam pattern: estimate future cost means **Pricing Calculator**; analyse past cost means **Cost Explorer**; alert me when spending exceeds an amount means **Budgets**.

### 8. Cost optimisation practices

- **Right-size**: choose instance sizes that match actual utilisation (Compute Optimizer helps).
- **Stop or schedule** non-production resources outside working hours.
- Use **Savings Plans or Reserved Instances** for steady workloads and **Spot** for interruptible ones.
- Use **S3 lifecycle policies** and Intelligent-Tiering for storage.
- Prefer **managed and serverless** services where they reduce idle capacity.
- **Delete unused resources**: unattached EBS volumes, old snapshots, idle load balancers and unused Elastic IP addresses.

### 9. The AWS Free Tier

AWS changed its Free Tier for accounts created **on or after 15 July 2025**:

- New customers receive **USD 100 in AWS credits** at sign-up and can earn up to **USD 100 more** by completing introductory activities, such as launching an EC2 instance or setting up a budget.
- At sign-up you choose a **free plan** or a **paid plan**. The free plan lasts until the credits run out or **six months** pass, whichever comes first, and some expensive services are not available on it. You can upgrade to a paid plan at any time.
- Some services remain **always free** up to monthly limits, for example a number of AWS Lambda requests and Amazon DynamoDB storage.

Accounts created before 15 July 2025 stay on the legacy Free Tier, which offered 12-month trials for certain services. Free Tier details change, so check the AWS Free Tier page before relying on specific limits. Whatever the plan, set an **AWS Budget alert** on day one.

## Part C: Support

### 10. AWS Support plans

In December 2025 AWS introduced a new support line-up. All customers get **Basic Support**; three paid plans offer increasing levels of help:

| Plan | Highlights |
|---|---|
| **Basic** (free, all customers) | Customer service for billing and account questions, documentation, whitepapers, **AWS re:Post**, the AWS Health Dashboard, and core Trusted Advisor checks |
| **Business Support+** | 24/7 technical support from engineers (with AI-assisted help), full Trusted Advisor checks, fast response for critical cases (around 30 minutes). Suited to production workloads |
| **Enterprise Support** | Everything in Business Support+, a designated **Technical Account Manager (TAM)**, proactive architecture and operations reviews, and 15-minute response for business-critical cases |
| **Unified Operations** | The highest tier, for mission-critical workloads: a dedicated team and the fastest response, including incident detection and response |

The older **Developer**, **Business** (classic) and **Enterprise On-Ramp** plans are closed to new subscribers and are being retired by **1 January 2027**. You may still see them in older study material.

### 11. Other sources of help

- **AWS re:Post**: a community question-and-answer site, plus AWS knowledge centre articles.
- **AWS documentation**, **whitepapers** and the **AWS Prescriptive Guidance** library.
- **AWS Professional Services** and the **AWS Partner Network (APN)**: consulting partners and technology partners who help design, migrate and operate workloads.
- **AWS Marketplace**: a digital catalogue for finding, buying and deploying third-party software that runs on AWS.
- **AWS Skill Builder** and **AWS Training and Certification** for learning.
- **AWS Trust & Safety team**: report suspected abuse of AWS resources, such as spam or attacks originating from AWS IP addresses.

## Summary

- CloudWatch monitors performance; CloudTrail audits API calls; Config tracks configuration and compliance.
- Trusted Advisor checks cost, performance, security, fault tolerance, service quotas and operational excellence.
- You pay for compute, storage and outbound data transfer; inbound transfer is generally free.
- Pricing Calculator estimates, Cost Explorer analyses, Budgets alerts; tags attribute costs.
- New accounts get credit-based Free Tier plans. Paid support plans are now Business Support+, Enterprise and Unified Operations.

## Further reading

- AWS documentation: "What is Amazon CloudWatch?", "What is AWS CloudTrail?", "AWS Trusted Advisor check reference", "AWS Free Tier", and "Compare AWS Support plans".
