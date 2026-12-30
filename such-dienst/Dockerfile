FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY suchdienst suchdienst
RUN useradd --system dienst && mkdir /data && chown dienst /data
USER dienst
ENV SD_HOST=0.0.0.0 SD_QUOTA_FILE=/data/quota.json PYTHONUNBUFFERED=1
EXPOSE 8080
CMD ["python", "-m", "suchdienst.server"]
