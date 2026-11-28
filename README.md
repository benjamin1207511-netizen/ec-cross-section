# EC Cross Section · BAMC

宝安中学气象社（BAMC）的 **ECMWF IFS / AIFS 时间-高度剖面工作台**。

读取 ECMWF IFS / AIFS 0.25° 气压层场，画 1000–100hPa、最多 240 小时的剖面：

- 相对湿度 RH 填色
- 风矢（含 925 / 1000hPa）
- Omega 垂直速度等值线
- 深圳、广州、清远、湛江、珠海站点
- 240h 固定时长
- 下载 PNG

![深圳 AIFS 剖面](docs/shenzhen-aifs-section-chart.png)

完整工作台：

![剖面工作台](docs/shenzhen-aifs-section.png)

移动端：控制面板上下堆叠，图表按 900px 宽度横向滑动查看。

![移动端剖面](docs/shenzhen-aifs-section-mobile.png)

## 快速开始

要求 **Node.js >= 20**。

```bash
npm start
# 打开 http://127.0.0.1:8787
```

首次请求会拉取 16 层气压场，通常 2–6 秒；之后缓存 30 分钟。

```bash
npm test
npm run dev
```

## 数据

| 来源 | 内容 | 接入 |
| --- | --- | --- |
| ECMWF IFS 0.25° | 1000–100hPa 温度、湿度、风、垂直速度 | Open-Meteo pressure-level API |
| ECMWF AIFS 0.25° | 1000–100hPa 温度、湿度、风、垂直速度 | Open-Meteo AIFS API |
| ECMWF open-data | 原始模式来源 | 经 Open-Meteo 代理 |

默认：**深圳 59493 · ECMWF AIFS 0.25° · 240h**。

> 这是对模式气压层场的展示和诊断，不是官方预报；预警与防灾信息以官方发布为准。

## 页面结构

```text
ec-cross-section/
├─ server/
│  ├─ index.js           # HTTP 服务、/api/section、静态资源
│  ├─ config.js          # 端口、base path、缓存
│  ├─ lib/               # HTTP 缓存与时间工具
│  └─ sources/section.js # 16 层气压场抓取与解析
├─ public/
│  ├─ index.html         # 剖面工作台
│  ├─ section.css
│  ├─ section.js         # SVG 剖面、风矢、Omega 等值线、PNG 导出
│  └─ assets/            # BAMC 社徽与 favicon
├─ docs/                 # 截图
├─ test/section.test.js
├─ Dockerfile
└─ package.json
```

## API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/section?station=shenzhen&model=ecmwf_aifs025_single` | 剖面 JSON |
| `GET` | `/api/health` | 健康检查 |
| `GET` | `/api/about` | 来源说明 |

`station`：

- `shenzhen` 59493
- `guangzhou` 59287
- `qingyuan` 59280
- `zhanjiang` 59658
- `zhuhai` 59488

`model`：

- `ecmwf_ifs025`
- `ecmwf_aifs025_single`

返回字段：

```text
times, levels,
fields.rh, fields.omega,
fields.windSpeed, fields.windDir
```

## 部署

### 子路径

```bash
BASE_PATH=/ec-cross-section/ PORT=8787 node server/index.js
```

Nginx：

```nginx
location /ec-cross-section/ {
  proxy_pass http://127.0.0.1:8787/;
  proxy_set_header Host $host;
}
```

### Docker

```bash
docker build -t ec-cross-section .
docker run -p 8787:8787 ec-cross-section
```

### 环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PORT` | `8787` | 监听端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `BASE_PATH` | `/` | 子路径部署 |
| `CACHE_DIR` | `./data/cache` | 缓存目录 |

## 说明

- 剖面是 Open-Meteo 提供的 ECMWF 气压层场，AIFS/IFS 均为 0.25°。
- 风矢按 10 kt 一长划、5 kt 一半划绘制。
- Omega 为垂直速度换算量，蓝色虚线表示上升，橙色实线表示下沉。
- 不做干燥/湿润等定性标注，只展示要素场。

© 2026 宝安中学气象社 · MIT License
