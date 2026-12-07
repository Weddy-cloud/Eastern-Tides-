# Week 1: Cloud Computing Concepts

## Learning outcomes

- Define cloud computing and its essential characteristics.
- Compare the service models **IaaS**, **PaaS** and **SaaS**, and the deployment models **public**, **private** and **hybrid** cloud.
- Explain the six advantages of cloud computing described by AWS.
- Explain **capital expenditure (CapEx)** versus **operational expenditure (OpEx)** and economies of scale.
- Name the six pillars of the **AWS Well-Architected Framework**.

## 1. What is cloud computing?

**Cloud computing** is the on-demand delivery of IT resources (compute, storage, databases, networking, analytics, machine learning and more) over the internet with **pay-as-you-go** pricing. Instead of buying, owning and maintaining physical data centres and servers, you rent capacity from a cloud provider such as **Amazon Web Services (AWS)** and pay only for what you use.

The US National Institute of Standards and Technology (NIST) lists five essential characteristics:

1. **On-demand self-service**: provision resources yourself, in minutes, without contacting the provider.
2. **Broad network access**: resources are available over the network from many kinds of devices.
3. **Resource pooling**: the provider serves many customers (tenants) from shared physical infrastructure.
4. **Rapid elasticity**: capacity can grow and shrink quickly, often automatically, to match demand.
5. **Measured service**: usage is metered, so you pay for what you consume.

AWS launched its first widely used services, Amazon S3 and Amazon EC2, in 2006, and is today one of the largest cloud providers, alongside Microsoft Azure and Google Cloud.

## 2. Service models

The service models describe **how much the provider manages** for you.

| Model | You manage | Provider manages | AWS examples |
|---|---|---|---|
| **IaaS** (Infrastructure as a Service) | Operating system, runtime, application, data | Physical hardware, networking, virtualisation | Amazon EC2, Amazon VPC, Amazon EBS |
| **PaaS** (Platform as a Service) | Application code and data | Everything underneath, including OS patching and scaling infrastructure | AWS Elastic Beanstalk, AWS Lambda, Amazon RDS |
| **SaaS** (Software as a Service) | Your data and user settings | The whole application | Amazon Connect (contact centre), and third-party apps such as web email or office suites |

The more the provider manages, the less operational work you do, but the less control you have. **Serverless** services (AWS Lambda, Amazon DynamoDB, AWS Fargate, Amazon S3) go further: there are no servers for you to provision or patch, they scale automatically, and you usually pay per request or per unit of work rather than for idle capacity.

## 3. Deployment models

- **Public cloud** (sometimes called cloud-native or "all-in" cloud): all parts of the application run in the cloud on the provider's infrastructure.
- **Private cloud** (on-premises): resources are deployed in the organisation's own data centre using virtualisation and resource-management tools. It offers maximum control but keeps the costs and work of running hardware.
- **Hybrid cloud**: connects cloud resources with on-premises infrastructure. Common when legacy systems must remain on-premises, or for regulatory reasons. AWS services such as **AWS Outposts** (AWS-managed racks in your data centre), **AWS Direct Connect** and **AWS Storage Gateway** support hybrid architectures.

## 4. The six advantages of cloud computing

AWS describes six advantages. These are a frequent exam topic.

1. **Trade fixed expense for variable expense.** Instead of investing heavily in data centres and servers before you know how you will use them, you pay only when you consume resources.
2. **Benefit from massive economies of scale.** Because usage from hundreds of thousands of customers is aggregated, providers achieve lower costs and pass them on as lower prices.
3. **Stop guessing capacity.** On-premises you must predict demand: too little capacity and users suffer, too much and money is wasted on idle servers. In the cloud you scale up or down as needed.
4. **Increase speed and agility.** New resources are a few clicks or one API call away, reducing the time to make resources available from weeks to minutes. Teams can experiment cheaply.
5. **Stop spending money running and maintaining data centres.** Focus on your customers and products instead of racking, stacking and powering servers.
6. **Go global in minutes.** Deploy an application in multiple Regions around the world, giving users lower latency at minimal cost.

## 5. CapEx versus OpEx

- **Capital expenditure (CapEx)** is money spent up front on physical assets, such as buying servers, storage arrays and a building to house them. The investment is made before you know actual demand and is depreciated over years.
- **Operational expenditure (OpEx)** is ongoing spending on running the business, such as paying for the cloud resources consumed this month.

Moving to the cloud shifts IT spending from CapEx to OpEx. This lowers the barrier to starting a project and reduces the financial risk of over-provisioning. Note that the cloud is not automatically cheaper: an organisation must still choose the right resource sizes and pricing models, and switch off what it does not use (see Week 7).

When comparing costs, include the **total cost of ownership (TCO)** of on-premises infrastructure: hardware, software licences, power, cooling, physical security, floor space, network connectivity and the staff to operate it all.

## 6. Elasticity, scalability and high availability

- **Scalability**: the ability to handle more load by adding resources. **Vertical scaling** (scale up) makes a single server bigger; **horizontal scaling** (scale out) adds more servers.
- **Elasticity**: scaling automatically and in both directions as demand changes, so you pay only for the capacity needed at that moment. EC2 Auto Scaling (Week 4) provides elasticity.
- **High availability**: the system keeps working when a component fails, by running redundant copies, typically across multiple **Availability Zones** (Week 2).
- **Fault tolerance**: a stricter goal, where the system continues operating without interruption or degradation when components fail.
- **Agility**: the speed at which teams can experiment and deliver.

## 7. The AWS Well-Architected Framework

The **AWS Well-Architected Framework** is a set of best practices for designing and operating reliable, secure, efficient, cost-effective and sustainable systems in the cloud. It has **six pillars**:

1. **Operational excellence**: run and monitor systems, and continuously improve processes. Key practice: perform operations as code, and make frequent, small, reversible changes.
2. **Security**: protect data, systems and assets. Key practices: implement a strong identity foundation (least privilege), enable traceability, apply security at all layers, and encrypt data in transit and at rest.
3. **Reliability**: recover from failures and meet demand. Key practices: automatically recover from failure, test recovery procedures, scale horizontally, and stop guessing capacity.
4. **Performance efficiency**: use resources efficiently as demand and technology change. Key practices: use serverless architectures, go global in minutes, experiment more often.
5. **Cost optimization**: avoid unnecessary costs. Key practices: adopt a consumption model, measure overall efficiency, and analyse and attribute expenditure.
6. **Sustainability**: minimise the environmental impact of running cloud workloads. Key practices: maximise utilisation, use managed services, and reduce the downstream impact of your workloads.

The **AWS Well-Architected Tool** in the console lets teams review a workload against these pillars and track improvements.

## 8. The AWS Cloud Adoption Framework (overview)

The **AWS Cloud Adoption Framework (AWS CAF)** helps organisations plan a move to the cloud. It groups capabilities into six **perspectives**: Business, People, Governance, Platform, Security and Operations. The first three are mostly business-focused; the last three are mostly technical.

Migration strategies are often summarised as the **7 Rs**: retire, retain, rehost ("lift and shift"), relocate, repurchase (move to SaaS), replatform ("lift, tinker and shift") and refactor or re-architect (redesign to be cloud-native).

## Summary

- Cloud computing is on-demand IT resources over the internet with pay-as-you-go pricing.
- IaaS, PaaS and SaaS differ in how much the provider manages; serverless removes server management entirely.
- The six advantages: variable expense, economies of scale, stop guessing capacity, speed and agility, no data centre maintenance, go global in minutes.
- The Well-Architected Framework has six pillars: operational excellence, security, reliability, performance efficiency, cost optimization and sustainability.

## Further reading

- AWS whitepaper: "Overview of Amazon Web Services", section "Six advantages of cloud computing".
- AWS documentation: "AWS Well-Architected Framework" and "AWS Cloud Adoption Framework".
