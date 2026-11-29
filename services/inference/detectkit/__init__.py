"""detectkit: detection models, ensembles and evidence generation.

Shared by the inference service (services/inference/app.py) and the training /
evaluation scripts under ml/, so that training and serving use identical code.
Modules that need torch are imported lazily so stub mode works without it.
"""

__version__ = "0.1.0"
