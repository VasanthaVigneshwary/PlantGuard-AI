FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/app/backend \
    PLANT_GUARD_UPLOAD_DIR=/data/uploads

WORKDIR /app
COPY backend/requirements-api.txt /app/requirements-api.txt
RUN python -m pip install --upgrade pip && \
    python -m pip install -r /app/requirements-api.txt

COPY backend/ /app/backend/
WORKDIR /app/backend

# Fail the image build if Git LFS supplied pointer text instead of the real
# ONNX graph and its external tensor data.
RUN python -c "from pathlib import Path; p=Path('ml/models/efficientnet_v2_s_best.onnx'); d=Path('ml/models/efficientnet_v2_s_best.onnx.data'); assert p.is_file() and p.stat().st_size > 1_000_000, 'Missing ONNX model or unresolved Git LFS pointer'; assert d.is_file() and d.stat().st_size > 10_000_000, 'Missing ONNX external tensor data'; assert not p.read_bytes()[:64].startswith(b'version https://git-lfs.github.com/spec/v1'), 'ONNX model is a Git LFS pointer'"

EXPOSE 8000
VOLUME ["/data/uploads"]
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 \
  CMD python -c "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/', timeout=2)" || exit 1
CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
