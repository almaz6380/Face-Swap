# FaceReact KI-Server – läuft als kostenloser Hugging-Face-Space (CPU) oder überall, wo Docker läuft
FROM python:3.13-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg build-essential curl unzip \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
# KI-Modelle beim Bauen laden, damit der Server schnell startet
RUN mkdir -p /models/models/buffalo_l \
 && curl -fsSL -o /tmp/b.zip https://github.com/deepinsight/insightface/releases/download/v0.7/buffalo_l.zip \
 && unzip -q /tmp/b.zip det_10g.onnx w600k_r50.onnx -d /models/models/buffalo_l && rm /tmp/b.zip \
 && curl -fsSL -o /models/inswapper_128.onnx https://huggingface.co/ezioruan/inswapper_128.onnx/resolve/main/inswapper_128.onnx \
 && curl -fsSL -o /models/gpen_bfr_256.onnx https://github.com/facefusion/facefusion-assets/releases/download/models-3.0.0/gpen_bfr_256.onnx
COPY app.py .
RUN useradd -m -u 1000 user && mkdir -p /tmp/facereact-jobs && chown user /tmp/facereact-jobs
USER user
ENV MODELS=/models PYTHONUNBUFFERED=1
EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
