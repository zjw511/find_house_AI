# 🏠 个人租房对比工具

一键录入房源、设置偏好条件、AI 智能生成对比分析报告。

## ✨ 功能

- 📝 **房源管理** — 手动填写或粘贴网址 AI 自动提取，本地持久化存储
- 🔒 **硬性条件** — 预算、位置、房型、面积、设施等门槛要求
- 🌈 **软偏好** — 装修风格、交通、周边设施，支持权重调节
- 🤖 **AI 对比报告** — 本地算法评分 + LongCat 大模型深度分析
- 🪄 **智能识别填充** — 输入租房链接，AI 自动抓取并填入表单
- 💾 **纯本地存储** — 数据仅存浏览器 localStorage，无需服务器

## 🚀 快速开始

```bash
# 1. 克隆仓库
git clone https://github.com/zjw511/find_house_AI.git
cd find_house_AI

# 2. 配置 API Key
cp .env.example .env
# 编辑 .env 填入你的 LongCat API Key

# 3. 启动
python server.py
# 浏览器打开 http://localhost:3000
```

## 📖 使用指南

### 添加房源
- **手动录入**：左侧表单填写名称、位置、房型、租金等信息
- **智能识别**：输入租房链接 → 点击「🪄 智能识别填充」→ AI 自动填表
- **粘贴提取**：复制网页房源描述 → 粘贴到「📋 手动粘贴提取」→ AI 提取

### 设置偏好
- 右侧面板设置硬性条件（预算区间、必需设施等）和软偏好（装修风格、交通等）
- 拖动滑块调整各项权重，合计 100% 为平衡状态

### 生成报告
- 添加至少 1 套房源后，点击「✨ 生成 AI 对比报告」
- 报告含综合排名、逐套优劣势分析、六维度分项评分
- 点击「🤖 AI 深度对比分析」获取大模型专业建议

## 🛠 技术栈

| 层 | 技术 |
|---|------|
| 前端 | HTML / CSS / Vanilla JS |
| 存储 | localStorage |
| 服务 | Python http.server + API 代理 |
| AI | LongCat-Flash-Lite (OpenAI 兼容) |

## 📁 项目结构

```
find_house_AI/
├── index.html          # 主页面
├── server.py           # 本地服务器 + API 代理
├── .env.example        # 环境变量模板
├── .gitignore
├── css/
│   └── style.css       # 样式（响应式）
└── js/
    ├── storage.js      # 本地存储模块
    └── app.js          # 核心业务逻辑
```
