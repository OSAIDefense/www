---
title: 'Open Weights Are Not Open Source, and Lawmakers Need to Know the Difference'
dek: Two terms that are used interchangeably mean different things. Getting them wrong produces bad law, whichever way the error runs.
kind: Explainer
author: OSAI Defense Policy Team
published: 2026-12-11
topics: [open-weights, open-source]
citations:
  - label: 'Open Source Initiative, The Open Source Definition'
    url: https://opensource.org/osd
  - label: 'Open Source Initiative, The Open Source AI Definition 1.0'
    url: https://opensource.org/ai/open-source-ai-definition
  - label: 'NTIA, Dual-Use Foundation Models with Widely Available Model Weights (July 30, 2024)'
    url: https://www.ntia.gov/issues/artificial-intelligence/open-model-weights-report
review:
  status: draft
---

Policy debates about AI keep reaching for the phrase "open-source AI." Often what is meant is something narrower: a model whose **weights** have been published. The difference is not pedantic. It decides who is covered by a rule, what a developer must release, and whether a law protects the thing it claims to protect.

## What "open weights" means

<span class="claim claim--fact">Fact</span> An AI model's weights are the numbers it learned during training. When a developer publishes them, anyone can download the model, run it on their own hardware, and adapt it. That is what "open-weight" means, and nothing more. An open-weight release may come with a license that restricts some uses. It usually does not include the training data or the code used to build the model.

## What "open source" means

<span class="claim claim--fact">Fact</span> For software, "open source" has a long-established meaning maintained by the Open Source Initiative: a license must allow free redistribution, provide source code, permit modifications and derived works, and not discriminate against people or fields of use.

<span class="claim claim--fact">Fact</span> In 2024 the OSI published the Open Source AI Definition 1.0. Under it, an AI system is open source only if it grants the freedoms to use, study, modify and share it. It must also make available the model parameters, the complete code used to train and run it, and enough detail about the training data that a skilled person could build a substantially equivalent system.

By that standard, many models described as "open source" in the press are open-weight, not open source.

## Why the distinction matters in law

<span class="claim claim--argument">Our argument</span> Lawmakers make two opposite mistakes.

**The first mistake is drafting an exemption for "open-source AI" and assuming it protects open-weight developers.** If the statute borrows a strict definition, most real-world open models fall outside it. An exemption meant to protect a public good ends up covering almost nothing.

**The second mistake is writing a rule about "releasing" or "deploying" models that sweeps in open publication without saying so.** When "deploy" is defined to include making a model available for download, a duty designed for companies that sell AI services can attach to anyone who publishes weights. Some bills before Congress do this on purpose. Others may do it by accident. Our [legislative analysis](/research/read-the-definitions/) walks through examples.

## Openness is a spectrum

<span class="claim claim--fact">Fact</span> In practice, AI systems range from closed models available only through an API, through open weights under restrictive or permissive licenses, to fully open-source systems that release code and data information as well. Each step adds capabilities for users: running locally, fine-tuning, using commercially, and reproducing the model.

<span class="claim claim--position">OSAI Defense position</span> We defend the whole open end of that spectrum. Open weights alone already deliver competition, privacy and independence from a few providers. Fully open-source AI goes further and makes deep independent scrutiny possible. Legislation should name which one it means, define it precisely, and protect both.

## What the government's own review found

<span class="claim claim--research">Research finding</span> In July 2024, after a public comment process, the Commerce Department's NTIA reported that current evidence was not sufficient to definitively determine either that restrictions on open-weight models were warranted, or that restrictions would never be appropriate in the future. It recommended that the government actively monitor risks and prepare to act if heightened risks emerge.

That is a sensible baseline: take risks seriously, measure them, and avoid sweeping restrictions on publishing models unless the evidence supports them.
