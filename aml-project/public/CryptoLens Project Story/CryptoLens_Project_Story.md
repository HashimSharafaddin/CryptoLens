<div align="center">
  <img src="logo_TB.png" alt="CryptoLens logo" width="420"/>
</div>

# CryptoLens
## Project Development Story
### A clearer, visual-first story of how the AML project evolved

This file tells the story of **CryptoLens**, a Bitcoin Anti-Money-Laundering detection project built on the Elliptic transaction graph.

This updated version is intentionally **more visual and easier to read**. The blurry notebook contact sheets were removed from the main story and replaced with **larger original figures** from the notebooks so the reader can actually notice what changed from one phase to the next.

---

## Team

| Role | Name |
|---|---|
| Team Member | **Raghad Majed** |
| Team Member | **Afnan Nashmi** |
| Team Member | **Rana Awad** |
| Supervisor | **Dr. Ahmed Ali** |

---

## 1. Project overview

CryptoLens aims to detect **illicit Bitcoin transactions** using **Graph Neural Networks (GNNs)**.

The project did not grow in one straight line. It moved through clear stages:

1. building the first usable graph pipeline,
2. improving training and GPU workflow,
3. reaching a strong early benchmark,
4. trying bold but risky ideas,
5. returning to a more stable design,
6. choosing the version that balanced performance and difficulty best.

The most important conclusion of the whole story is this:

> The final chosen version was **not** the most complicated one.  
> It was the one that gave the **best balance between quality, stability, and practical difficulty**.

---

## 2. Notebook timeline

<img src="story_timeline_versions.png" alt="CryptoLens timeline" width="100%"/>

### Important timeline note

- **V3.ipynb** already contains what happened in **V2** and also mentions **V1**.
- **Final_AML_GNN.ipynb** is also called **V11b_GPU.ipynb**.
- It was completed **before** `V12_AML_GNN.ipynb`.
- Even though V12 came later, **Final_AML_GNN / V11b_GPU** was chosen as the final project version because it gave the best performance with fewer difficulties.

---

## 3. Why the earlier notebook images looked bad

The earlier document used some **small preview images** from notebook contact sheets. Those were fine as tiny summaries, but once they were shown larger in Markdown, they became blurry and hard to notice.

So this version fixes that by using:

- larger exported plots,
- full dashboards,
- full comparison figures,
- and fewer tiny previews.

---

## 4. The data challenge that shaped the project

<img src="final_eda_dashboard.png" alt="Elliptic dataset EDA" width="100%"/>

Before model design, the dataset already explained why the task was difficult.

### What this image tells us

- the **illicit class is rare**, so imbalance is a real problem,
- the **test period is harder** than train and validation,
- node behaviour changes over time,
- and a good AML model needs more than raw accuracy.

That is why the project kept returning to the same practical questions:

- how to handle imbalance,
- how to calibrate probabilities,
- how to reduce false positives,
- and how to choose the decision threshold well.

---

## 5. Version names used in the story

| Version | Story name | Why it matters |
|---|---|---|
| **V1** | **The First Spark** | Earliest hidden beginning |
| **V2** | **The First Redesign** | First major early revision |
| **V3** | **The Foundation Story** | First visible notebook that explains the early journey |
| **V4_GPU** | **The Optimization Bridge** | Better workflow and preparation |
| **V5_GPU** | **The Breakthrough Benchmark** | First major strong result |
| **V6_GPU** | **The Risky Architecture Shift** | Strong ideas, weaker balance |
| **V7_GPU** | **The Calibration Wake-Up Call** | High ranking quality, threshold trouble |
| **V8_GPU** | **The Recovery Pass** | Simpler recovery |
| **V9_GPU** | **The Overloaded Experiment** | Complexity hurt stability |
| **V10_GPU** | **The Stable Comeback** | Return to proven ideas |
| **V11_GPU** | **The Structural Upgrade** | Directed graph features improved control |
| **Final_AML_GNN / V11b_GPU** | **The Chosen Final Balance** | Best overall practical version |
| **V12_AML_GNN** | **The Advanced Expansion** | Bigger research extension |
| **V13_AML_GNN** | **The Semi-Supervised Leap** | Pseudo-labeling and calibration expansion |
| **V14_AML_GNN** | **The Maximum Complexity Stage** | Most complex extension |

---

## 6. Phase 0 — The hidden beginning
### V1 — *The First Spark* and V2 — *The First Redesign*

The visible notebook story starts at **V3**, but V3 itself makes it clear that earlier work already happened.

That means the project actually began like this:

- **V1**: the first attempt,
- **V2**: the first meaningful redesign,
- **V3**: the first notebook that gathers the early journey into a visible full workflow.

So V3 is not a cold start. It is the first notebook that tells the story **after the team had already learned from earlier attempts**.

---

## 7. Phase 1 — Building the project foundation
### V3 — *The Foundation Story*

<img src="V3_cell32_out1.png" alt="V3 includes V2 curves and confusion matrices" width="100%"/>

This figure is important because it visually shows that **V3 is already talking about V2 results**. That is exactly why V3 is the first real storyteller of the project, not just another notebook version.

<img src="v3_ensemble_comparison.png" alt="V3 ensemble comparison" width="100%"/>

### What V3 achieved

| V3 snapshot | Value |
|---|---:|
| GCN F1 | 0.7356 |
| GAT F1 | 0.6853 |
| SAGE F1 | 0.7404 |
| **Ensemble F1** | **0.7481** |

### Why V3 mattered

- It proved the graph approach was workable.
- It compared more than one model instead of trusting one architecture.
- It showed early evidence that **ensembling** could beat single models.
- It preserved the memory of **V2** and indirectly **V1**, which makes it the first visible chapter of the project.

### V4_GPU — *The Optimization Bridge*

V4 was less about a dramatic headline result and more about making the workflow stronger:

- cleaner GPU usage,
- more consistent training,
- better preparation,
- and a more practical bridge to the stronger notebooks that came next.

---

## 8. Phase 2 — The first real breakthrough
### V5_GPU — *The Breakthrough Benchmark*

<img src="V5_cell12_out1.png" alt="V5 feature reduction heatmap" width="100%"/>

One of the practical improvements in V5 was better feature handling. The project reduced redundancy and made the input representation cleaner.

<img src="v5_training_curves.png" alt="V5 training curves" width="100%"/>

The training curves show something important: V5 was not only strong, it also looked **stable and believable**.

<img src="V5_cell47_out0.png" alt="V5 probability distributions" width="100%"/>

These probability distributions made the story even stronger because they showed that the models were separating licit and illicit behaviour in a useful way.

### Why V5 became a benchmark

| V5 test result | Value |
|---|---:|
| **F1** | **0.6074** |
| Precision | **0.8601** |
| Recall | 0.4695 |
| AUC | 0.8353 |
| TP | 246 |
| FP | **40** |

### Why this phase mattered

- It became the first strong practical benchmark.
- It delivered excellent precision and very low false positives.
- Later notebooks kept trying to beat it.

---

## 9. Phase 3 — The experimentation wave

<img src="performance_arc.png" alt="Performance arc across versions" width="100%"/>

After V5, the team entered a more experimental period. This was the research-heavy part of the story.

### What happened in this phase

| Version | Story name | What happened |
|---|---|---|
| V6 | The Risky Architecture Shift | New ideas were tried, but the final balance weakened |
| V7 | The Calibration Wake-Up Call | AUC became very strong, but threshold behaviour stayed difficult |
| V8 | The Recovery Pass | Simpler decisions recovered part of the lost ground |
| V9 | The Overloaded Experiment | Too much complexity reduced practical quality |

### Key lesson from this phase

A model can look impressive in one metric, especially **AUC**, but still fail to become the best final version if:

- thresholding is weak,
- false positives rise too much,
- or the whole pipeline becomes harder to trust and maintain.

---

## 10. Phase 4 — Returning to a stronger balance
### V10_GPU — *The Stable Comeback*

V10 marked the return to stronger foundations.

| Version | F1 | AUC | Meaning |
|---|---:|---:|---|
| V10 | 0.5991 | **0.8705** | Strong comeback with excellent ranking quality |

### V11_GPU — *The Structural Upgrade*

V11 improved the project in a very practical AML-specific way by adding more useful **directed structural information**.

| Version | F1 | AUC | TP | FP | Why it mattered |
|---|---:|---:|---:|---:|---|
| V10 | 0.5991 | 0.8705 | 263 | 91 | Strong ranking, but too many false positives |
| V11 | 0.6074 | 0.8559 | 263 | **79** | Better false-positive control |

This mattered because AML is directional by nature. Sending and receiving patterns are not the same, so directional graph structure gave the model a more realistic signal.

---

## 11. Phase 5 — The chosen final version
### Final_AML_GNN.ipynb / V11b_GPU — *The Chosen Final Balance*

This is the main decision point in the entire CryptoLens story.

- **Final_AML_GNN.ipynb = V11b_GPU.ipynb**
- it was done **before V12_AML_GNN.ipynb**
- and it was still chosen as the **final project version**

<img src="final_training_curves.png" alt="Final model training curves" width="100%"/>

The final version kept the strong ideas that worked and avoided adding too much difficulty.

<img src="final_results_dashboard.png" alt="Final complete dashboard" width="100%"/>

This dashboard captures the final version very well: overall performance, ROC, PR curve, confusion matrices, calibration, and the comparison with earlier versions all in one place.

### Final chosen result

| Final / V11b result | Value |
|---|---:|
| **F1** | **0.6110** |
| AUC | 0.8561 |
| Precision | 0.7629 |
| Recall | 0.5095 |
| TP | **267** |
| FP | 83 |

### Why this version was chosen

- It gave the **best F1** among the practical versions.
- It improved true positives.
- It stayed more stable than later advanced notebooks.
- It avoided the extra technical difficulty introduced in more experimental extensions.

This is why it became the final face of **CryptoLens**.

---

## 12. Phase 6 — The advanced research extensions
### V12_AML_GNN — *The Advanced Expansion*

<img src="v12_architecture_diagram.png" alt="V12 architecture" width="100%"/>

V12 expanded the system with richer ideas such as:

- **Graph Feature Propagation (GFP)**,
- **SAGE-Sum**,
- and more advanced ensemble behaviour.

<img src="V12_cell48_out0.png" alt="V12 validation metrics over training" width="100%"/>

This figure shows how V12 grew into a larger and more ambitious experiment.

<img src="v12_gfp_distributions.png" alt="V12 GFP distributions" width="100%"/>

These GFP distributions show that the propagated neighbourhood signals really contained useful information. So V12 was not a failure. It was a **strong research extension**.

### Final vs V12

| Version | F1 | AUC | TP | FP | Story |
|---|---:|---:|---:|---:|---|
| Final / V11b | **0.6110** | 0.8561 | 267 | 83 | Chosen final balance |
| V12 | 0.6085 | **0.8602** | 335 | 130 | Richer and more ambitious, but harder to control |

### Why V12 was not chosen as final

Because the project was not only trying to maximize one metric. It also cared about:

- false-positive control,
- practical stability,
- easier explanation,
- and lower difficulty in the final deliverable.

So even though V12 was strong, **the project still made the right final choice by keeping V11b / Final_AML_GNN as the selected version**.

### V13_AML_GNN — *The Semi-Supervised Leap*

V13 pushed the story further with pseudo-labeling and calibration extension.

| Version | F1 | AUC | TP | FP |
|---|---:|---:|---:|---:|
| V13 | 0.6087 | 0.8501 | 322 | 100 |

### V14_AML_GNN — *The Maximum Complexity Stage*

V14 became the widest extension in the story.

| Version | F1 | AUC | TP | FP |
|---|---:|---:|---:|---:|
| V14 | 0.6047 | 0.8387 | 319 | 100 |

These later notebooks were valuable for exploration, but they did not replace the chosen final version.

---

## 13. Full comparison table

| Version | Story name | F1 | AUC | Precision | Recall | TP | FP |
|---|---|---:|---:|---:|---:|---:|---:|
| V5 | The Breakthrough Benchmark | 0.6074 | 0.8353 | **0.8601** | 0.4695 | 246 | **40** |
| V6 | The Risky Architecture Shift | 0.5711 | 0.8431 | 0.7979 | 0.4447 | 233 | 59 |
| V7 | The Calibration Wake-Up Call | 0.5579 | **0.8793** | 0.8029 | 0.4275 | 224 | 55 |
| V8 | The Recovery Pass | 0.5877 | 0.8562 | 0.8322 | 0.4542 | 238 | 48 |
| V9 | The Overloaded Experiment | 0.5063 | 0.8437 | 0.6413 | 0.4981 | 261 | 146 |
| V10 | The Stable Comeback | 0.5991 | 0.8705 | 0.7429 | 0.5019 | 263 | 91 |
| V11 | The Structural Upgrade | 0.6074 | 0.8559 | 0.7690 | 0.5019 | 263 | 79 |
| **Final / V11b** | **The Chosen Final Balance** | **0.6110** | 0.8561 | 0.7629 | **0.5095** | **267** | 83 |
| V12 | The Advanced Expansion | 0.6085 | **0.8602** | 0.7204 | 0.5267 | 335 | 130 |
| V13 | The Semi-Supervised Leap | 0.6087 | 0.8501 | 0.7630 | 0.5063 | 322 | 100 |
| V14 | The Maximum Complexity Stage | 0.6047 | 0.8387 | 0.7613 | 0.5016 | 319 | 100 |

---

## 14. What helped, what hurt

### What clearly helped

| Idea | Why it helped |
|---|---|
| Stable focal loss settings | Better handling of class imbalance |
| Temporal split | More realistic evaluation |
| Ensemble design | Combined model strengths |
| Directed structural features | Better AML signal and lower false positives |
| Calibration | Better use of model scores |

### What created problems

| Idea | What happened |
|---|---|
| Unstable settings | Training instability and NaNs |
| Overloaded experimental pipelines | More difficulty without a clearly better final result |
| Aggressive propagation or extra complexity | More false positives or harder control |
| Overreliance on one metric | Good AUC alone did not guarantee the best final version |

---

## 15. Final conclusion

The CryptoLens story is easy to understand when told in sequence:

1. **V1 and V2** started the journey.
2. **V3** became the first visible full storyteller and already contained the memory of those early steps.
3. **V5** delivered the first strong practical breakthrough.
4. **V6 to V9** explored bold ideas and taught the team what not to keep.
5. **V10 and V11** brought the project back to a stronger balance.
6. **Final_AML_GNN / V11b_GPU** was chosen because it gave the best balance with fewer difficulties.
7. **V12 to V14** remained valuable advanced extensions, but not better final choices.

### Final takeaway

**CryptoLens succeeded because the team did not confuse complexity with quality.**  
The chosen final version won because it was strong, stable, and easier to defend as the final project.

