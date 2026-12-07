# Week 3: Security, Identity and Compliance

## Learning outcomes

- Explain the **shared responsibility model** and apply it to EC2, RDS and Lambda.
- Protect the **root user** and explain when it is needed.
- Use IAM **users**, **groups**, **roles** and **policies**, and apply the **principle of least privilege**.
- Describe AWS Organizations, service control policies and IAM Identity Center.
- Identify AWS security services for encryption, threat detection, DDoS protection and compliance reporting.

Security and compliance is the largest single domain in the AWS Certified Cloud Practitioner exam.

## 1. The shared responsibility model

Security in the cloud is a **shared responsibility** between AWS and the customer.

- **AWS is responsible for security OF the cloud**: the physical security of data centres, hardware, the global network, and the virtualisation layer (hypervisor) that runs customer instances.
- **The customer is responsible for security IN the cloud**: their data, identity and access management, the operating system and applications on EC2, network and firewall configuration (security groups), and encryption choices.

The split moves with the service type:

| Service | Customer responsibilities include |
|---|---|
| **Amazon EC2** (IaaS) | Guest OS patching, installed software, security group rules, data encryption, IAM |
| **Amazon RDS** (managed) | Database users and permissions, network access, enabling encryption, data. AWS patches the OS and database engine |
| **AWS Lambda / Amazon S3** (serverless) | Code or data, access policies, encryption settings. AWS manages all infrastructure and runtimes |

Some controls are **shared**: patch management (AWS patches infrastructure, you patch guest OS and applications), configuration management, and awareness and training.

A classic exam example: "Who is responsible for patching the operating system of an EC2 instance?" The **customer**. "Who patches the database engine on Amazon RDS?" **AWS**.

## 2. The root user

When you create an AWS account, you get the **root user**, identified by the email address used at sign-up. It has **complete, unrestricted access** to everything in the account, and its permissions cannot be limited by IAM policies.

Best practices:

- **Enable multi-factor authentication (MFA)** on the root user immediately.
- **Do not use the root user for everyday tasks.** Create administrative users or use IAM Identity Center instead.
- **Do not create access keys** for the root user.
- Store the root credentials securely and use them only for the few tasks that require them, such as changing the account's root email address or root password, closing the account, restoring permissions when the only administrator has been locked out, or editing an S3 bucket policy that accidentally denies everyone.

## 3. AWS Identity and Access Management (IAM)

**IAM** controls **who** (authentication) can do **what** (authorization) on **which resources**. IAM is a global service and has no additional charge.

- **IAM user**: an identity for a person or application, with long-term credentials (a console password and/or access keys). For people, AWS now recommends federated access through IAM Identity Center rather than individual IAM users.
- **IAM group**: a collection of users. Attach policies to groups (such as `Developers` or `Auditors`) rather than to individual users, so permissions are managed in one place. Groups cannot be nested.
- **IAM role**: an identity with permissions but **no long-term credentials**. It is **assumed** by a trusted entity, which receives **temporary security credentials**. Use roles for:
  - applications running on EC2 (an **instance profile**) or Lambda, so no access keys are stored in code;
  - cross-account access;
  - federated users signing in with a corporate or external identity provider.
- **IAM policy**: a JSON document that grants or denies permissions.

```
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::course-materials/*"
    }
  ]
}
```

A statement has an **Effect** (`Allow` or `Deny`), **Actions** (API operations), **Resources** (identified by Amazon Resource Names, ARNs) and optional **Conditions** (for example, only from a certain IP range or only with MFA).

Policy evaluation rules:

1. By default, everything is **implicitly denied**.
2. An explicit **Allow** grants access.
3. An explicit **Deny** always **overrides** any Allow.

**Identity-based policies** attach to users, groups and roles. **Resource-based policies** attach to resources such as S3 buckets and define who may access that resource.

### Least privilege

Grant only the permissions needed to perform a task, and nothing more. Start with minimal permissions and add as needed. **IAM Access Analyzer** helps by identifying resources shared with external entities and by generating policies based on actual activity.

### Credential best practices

- Require MFA for human users.
- Prefer temporary credentials (roles, Identity Center) over long-term access keys.
- If access keys are unavoidable, rotate them regularly and never commit them to source code repositories.
- Use the **IAM credential report** to audit users and their credential status.

## 4. Managing many accounts

- **AWS Organizations** centrally manages multiple AWS accounts. Accounts are grouped into **organizational units (OUs)**. Benefits include **consolidated billing** (one bill, combined volume discounts) and central governance.
- **Service control policies (SCPs)** set the **maximum** permissions for accounts in an OU. An SCP does not grant permissions by itself; it limits what IAM policies in those accounts can allow. SCPs even restrict the root users of member accounts.
- **AWS IAM Identity Center** (successor to AWS Single Sign-On) provides one place for workforce users to sign in and access multiple AWS accounts and business applications.
- **AWS Control Tower** sets up and governs a secure multi-account environment (a **landing zone**) following best practices.

## 5. Protecting data

- **Encryption at rest**: most storage services support it, often by default (Amazon S3 encrypts new objects by default). **AWS Key Management Service (KMS)** creates and manages encryption keys and integrates with most services. **AWS CloudHSM** provides dedicated hardware security modules for customers who must control their own HSMs.
- **Encryption in transit**: use TLS (HTTPS). **AWS Certificate Manager (ACM)** issues free public TLS certificates for use with load balancers and CloudFront and renews them automatically.
- **AWS Secrets Manager** stores database passwords and API keys and can rotate them automatically. **Systems Manager Parameter Store** stores configuration and secrets more simply.
- **Amazon Macie** uses machine learning to discover and protect sensitive data, such as personal information, in S3.

## 6. Network and application protection

- **Security groups** and **network ACLs** act as firewalls in a VPC (Week 6).
- **AWS WAF** (web application firewall) filters HTTP requests to CloudFront, Application Load Balancers and API Gateway, blocking common attacks such as SQL injection and cross-site scripting.
- **AWS Shield Standard** protects every AWS customer against common network and transport-layer DDoS attacks at **no extra cost**. **AWS Shield Advanced** is a paid service with enhanced detection, 24/7 access to the Shield Response Team, and cost protection against scaling charges caused by DDoS attacks.
- **AWS Firewall Manager** centrally manages WAF rules and security policies across accounts.

## 7. Detection and response

- **Amazon GuardDuty**: intelligent **threat detection** that continuously analyses sources such as CloudTrail events, VPC Flow Logs and DNS logs for malicious or unusual activity, such as compromised credentials or crypto-mining.
- **Amazon Inspector**: automated **vulnerability management** that scans EC2 instances, container images and Lambda functions for software vulnerabilities and unintended network exposure.
- **AWS Security Hub**: a central view of security findings from many services and checks against standards.
- **Amazon Detective**: analyses and visualises data to investigate the root cause of security findings.
- **AWS CloudTrail** (Week 7): records API calls for auditing: who did what, when and from where.

## 8. Compliance

AWS infrastructure is audited against many standards, such as ISO 27001, SOC 1/2/3 and PCI DSS. Being on a compliant infrastructure does not make your application compliant automatically; under the shared responsibility model you must configure your workloads correctly too.

- **AWS Artifact** is a self-service portal for downloading AWS compliance reports (such as SOC reports) and reviewing and accepting agreements.
- **AWS Config** (Week 7) records resource configurations and evaluates them against compliance rules.
- **AWS Audit Manager** helps continuously collect evidence for audits.

## Summary

- AWS secures the cloud; customers secure what they put in it. The line moves with the service type.
- Lock away the root user with MFA; use IAM roles and temporary credentials; follow least privilege.
- Explicit Deny overrides Allow; default is deny.
- Organizations and SCPs govern many accounts; IAM Identity Center provides single sign-on.
- KMS and ACM handle encryption; Shield and WAF protect applications; GuardDuty and Inspector detect threats and vulnerabilities; Artifact provides compliance reports.

## Further reading

- AWS documentation: "Shared Responsibility Model", "Security best practices in IAM", and "AWS Organizations User Guide".
