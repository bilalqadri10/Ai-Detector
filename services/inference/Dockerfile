# Build context: repository root
FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
ARG WITH_ML=1
COPY services/inference/requirements.txt services/inference/requirements-ml.txt ./
RUN pip install -r requirements.txt \
 && if [ "$WITH_ML" = "1" ]; then \
      pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu && \
      pip install -r requirements-ml.txt; \
    fi
COPY services/inference/detectkit ./detectkit
COPY services/inference/app.py ./
EXPOSE 5000
# one process (models are loaded once), several threads; ensembles serialise GPU/CPU-heavy work
CMD ["gunicorn", "-w", "1", "--threads", "4", "-b", "0.0.0.0:5000", "--timeout", "180", "app:create_app()"]
