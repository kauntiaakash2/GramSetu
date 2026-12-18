FROM python:3.13-slim
WORKDIR /srv
COPY requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock
COPY . .
CMD ["uvicorn","app.main:create_app","--factory","--host","0.0.0.0","--no-access-log"]
