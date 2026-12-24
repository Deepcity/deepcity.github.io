---
title: "API Agent: Embedding, MCP, Skills"
pubDatetime: 2026-03-07T00:00:00Z
modDatetime: 2026-03-15T00:00:00Z
description: "基于 Gemini API Cookbook 的 Agent 实操笔记，梳理 Embedding、Function Calling、MCP、Skills 与编排层关系。"
slug: "api-agent-embedding-mcp-skills"
draft: false
featured: true
tags:
  - "LLM"
  - "Agent"
  - "MCP"
  - "Embedding"
author: "Gang Sun"
timezone: "Asia/Shanghai"
---

## 前言

写于2026年3月7日，一个疯狂的AI基建时代。写下这篇记录时，Claude opus 4.6, GPT 5.4刚刚推出，国内Qwen 3.5核心团队离职，FARS刚刚产出140+篇论文。出于研究生的研究热忱与对AI智能替代的担忧写下这篇基于[Google Gemini API官方Cookbook](https://github.com/google-gemini/cookbook)的国内API Agent实操。

## 实验环境

| 环境项 | 配置与用途 |
| ------ | ---------- |
| 模型接口 | Google Gemini API，配合`google-genai` SDK调用模型 |
| 本地环境 | Windows 11 + WSL2 Ubuntu 24.04.3 LTS，用于本地脚本与MCP服务调试 |
| 交互实验 | Google Colab，用于运行官方Cookbook示例片段 |

## 从单轮对话到最小Agent

### 单轮对话与思考模式

```py
from google import genai
from google.colab import userdata

GOOGLE_API_KEY = userdata.get('GOOGLE_API_KEY')
client = genai.Client(api_key=GOOGLE_API_KEY)

MODEL_ID = "gemini-3.1-flash-lite-preview"

from IPython.display import Markdown

response = client.models.generate_content(
    model=MODEL_ID,
    contents="Please give me python code to sort a list."
)

display(Markdown(response.text))
```

只需配置`GOOGLE_API_KEY`环境变量，即可通过上述代码完成一次对话请求（轻量模型下调用成本极低）。

> 通过这样的方式也可以调整`system_instruction`以及模型采样参数。
>
> 有一个精确估算成本的技巧：`count_tokens`，会输出提示词的输入token数量。
>
> 现代模型（2026年3月）基本都已经是思考模型，对Google来讲是2.5之后的所有模型。值得注意的是GPT Instant也是思考模型。
>
> 对于这部分模型，`include_thoughts=True`控制是否返回模型的思考摘要；`thinking_budget`可以控制思考预算，但仅在部分模型（例如flash、flash-lite）上可用。

示例（实际复现时预览版`gemini-3.1-flash-lite-preview`已转为正式版`gemini-3.1-flash-lite`）：

```py
prompt = "A man moves his car to an hotel and tells the owner he’s bankrupt. Why?"

response = client.models.generate_content(
    model=MODEL_ID,
    contents=prompt,
    config=types.GenerateContentConfig(
        thinking_config=types.ThinkingConfig(
            include_thoughts=True,
            thinking_budget=1000,
        )
    ),
)

for part in response.parts:
    if not part.text:
        continue
    if part.thought:
        display(Markdown("### Thought summary:"))
        display(Markdown(part.text))
        print()
    else:
        display(Markdown("### Answer:"))
        display(Markdown(part.text))
        print()

print(
    f"We used {response.usage_metadata.thoughts_token_count} tokens for the thinking phase "
    f"and {response.usage_metadata.candidates_token_count} for the output."
)
```

> [!note] 运行输出（`gemini-3.1-flash-lite`）
>
> - **Thought summary（My Monopoly Strategy）**：*I need to explain the logic behind my abrupt declaration to the hotel owner: I'm playing Monopoly. Moving my car token onto another player's property—a hotel—resulted in me owing more rent than my remaining cash and assets could cover, effectively rendering me bankrupt.*
> - **Answer**：He was playing **Monopoly**. He landed his token (the car) on a property owned by the hotel owner and didn't have enough money to pay the rent, meaning he went bankrupt.
> - **Token统计**：`We used 126 tokens for the thinking phase and 41 for the output.`（`thoughts_token_count=126`，`candidates_token_count=41`，`prompt_token_count=20`，`total_token_count=187`）。

### Agent基本概念与两个实例

基本概念

正如Zhihu网友对Agent的清晰描述（很多人当时都在贬低Agent架构中不智能的部分会限制整体系统智能的上限），Agent整体是一个由智能体以及代码脚本构成的一个复杂状态机，通过互联网基础服务（例如Google Search API, Places API）构成的Task Bot。

![Agent 系统中 LLM、工具运行时与约束层的关系示意图](https://files.seeusercontent.com/2026/03/14/fAe8/20260314154349.png)

一般过程如下

- **LLM**：负责理解意图、选择动作、填参数、整合结果
- **Tool Runtime / Orchestrator**：负责真正执行动作
- **Schema / Policy**：负责约束和纠错

一次完整的工具调用闭环通常按如下链路流转：

```text
User --[prompt]--> LLM --[Function Call]--> Schema / Policy校验 --> Tool Runtime / Orchestrator执行 --[return]--> LLM汇总 --> User
```

从LLM的视角看，工具返回的`return`与用户输入的新一轮`prompt`本质上差别很小：LLM本身并不直接执行工具，而是由外部编排层执行完工具后，将`return`结果封装为新的输入消息追加回对话上下文，再交由LLM基于更新后的上下文token继续推理与生成。

#### 案例一：从Copilot规则原型到独立Blog Agent

[本博客早期GitHub Copilot自定义Agent配置快照（`.github` @ `a7aab38`）](https://github.com/Deepcity/deepcity.github.io/tree/a7aab38ea87efdd04183d73b14e2bf7c4ec5204a/.github)

这个案例是本博客早期搭建的写作与格式巡检Agent原型，目标是在本地借助GitHub Copilot自动检查文章的frontmatter结构、标签体系与Markdown规范，并在Markdown记忆文件中追踪系列文章进度（上方链接固定在本文发布时的历史快照）。Copilot的这类配置几乎是最原始的Agent形态，且在撰写这篇blog的过程中Copilot Edu已经不包含GPT5.4、Claude Sonnet与Opus，因此该早期快照更适合用来理解Agent的最小组成。

当时`.github/`下与Agent直接相关的目录结构如下：

```text
.github/
├── agents/                            # GitHub Copilot自定义Agent配置
│   ├── blog-lint.agent.md             # 博客文章格式检查Agent定义
│   └── blog-memory.md                 # 博客知识库与系列进度记忆文件
└── instructions/                      # GitHub Copilot按路径自动注入的规则指令
    ├── blog-format.instructions.md    # 博客Markdown格式规范指令
    └── frontend-style.instructions.md # 前端样式约定指令
```

##### `agents/` — GitHub Copilot自定义Agent

| 文件 | 说明 |
| ---- | ---- |
| `blog-lint.agent.md` | 定义博客文章格式检查Agent的角色、可用工具列表与工作模式，启动时要求读取`blog-memory.md`与`src/content.config.ts`，执行frontmatter校验、标签推断与系列追踪。 |
| `blog-memory.md` | 以Markdown表格手工维护博客长期上下文记忆（系列进度、已有标签注册表与已知问题），供Agent在后续任务中复用与回写。 |

##### `instructions/` — 为什么放在`.github/instructions/`而不是`docs/`？

| 文件 | `applyTo`适用范围 | 说明 |
| ---- | ----------------- | ---- |
| `blog-format.instructions.md` | `src/data/blog/**` | 博客文章frontmatter Schema、标签体系、Markdown正文规范与Slug命名约定。 |
| `frontend-style.instructions.md` | `{src/styles/**,src/components/**,src/layouts/**}` | 前端样式约定，包括层叠样式表（Cascading Style Sheets, CSS）变量主题系统、Tailwind v4映射、暗色模式与排版布局约定。 |

这两份规范没有放在面向人类阅读的`docs/`目录，而是放在`.github/instructions/`下并采用`*.instructions.md`命名，是因为这是GitHub Copilot的**自动发现约定**：Copilot会解析文件头部frontmatter中的`applyTo`路径通配符（例如`src/data/blog/**`或`{src/styles/**,src/components/**,src/layouts/**}`），当会话涉及匹配路径的文件时自动将对应规范注入模型上下文；相比之下，`docs/`里的文档只是被动的人类说明文档，不会被Copilot按文件路径自动挂载。

当时这套原型的执行链路如下：

```text
用户输入
    │
    ▼
Copilot 根据 description 字段匹配并激活 Blog Lint Agent
    │
    ▼
Agent 读取 blog-memory.md + src/content.config.ts
    │
    ▼
┌───────────────────────────────────┐
│  根据模式执行任务                  │
│  • 格式检查  • 批量扫描            │
│  • 自动修复  • 系列追踪            │
└───────────────────────────────────┘
    │
    ▼
输出中文报告（或直接修改文件）
    │
    ▼
若内容变化 → 更新 blog-memory.md（持久化状态）
```

##### 从早期原型到独立Blog Agent的两阶段演进

1. **早期Copilot原型的问题**：它本质上只是一个被动拼装上下文的提示词规则层，并没有独立于编辑器会话之外的确定性校验与运行循环；同时缺少Git钩子（Hook）与持续集成（Continuous Integration, CI）门禁，导致规则无法在提交前强制生效；更关键的是，记忆文件`blog-memory.md`全靠大模型自由改写整份Markdown文档，不仅每次读写消耗大量Token，而且状态极易漂移（甚至连`blog-lint.agent.md`自身的工具声明与约束说明都容易出现不同步）。
2. **后续演进（本博客当前独立的TypeScript Blog Agent，[`src/agent/`](https://github.com/Deepcity/deepcity.github.io/tree/main/src/agent)）**：为了解决上述痛点，后续我将博客Agent从Copilot提示词配置抽离为独立的TypeScript程序系统，按职责拆分为多层协作：
   - **确定性硬校验（`src/agent/core/checks.ts`）**：把frontmatter字段、标签与Markdown硬规则下沉为纯代码校验，不靠模型“自觉遵守”；
   - **轻量知识图谱（`src/agent/core/knowledge.ts`）**：统一维护全站文章关联映射（`map.json`）与人工覆写规则（`overrides.yml`）；
   - **结构化JSON（JavaScript Object Notation）持久记忆（`src/agent/memory/memory-store.ts`）**：用结构化JSON替代自由文本Markdown记忆，消除状态漂移与无谓Token开销；
   - **构建期静态Sidecar分析（`src/agent/core/analyzer.ts`、`src/agent/core/home-panel.ts`）**：调用Gemini按内容哈希增量生成文章评审与首页导览的静态JSON侧栏数据；
   - **本地Hook与CI只读门禁**：通过`lefthook`在`pre-commit` / `pre-push`自动执行代码检查、单元测试与变更文章严格校验，并在CI中通过`./agent --all --mode ci`执行不调用大模型、不写文件的只读新鲜度门禁。

#### 案例二：Gemini-Tuxun-Agent（带工具循环与自反思的状态机）

通过Claude 4.6 vibe coding完成的Gemini图寻定位Agent：[Deepcity/Gemini-Tuxun-Agent](https://github.com/Deepcity/Gemini-Tuxun-Agent)。

相比案例一的规则原型，这个项目已经具备完整的Agent状态机雏形：它接收一张或多张街景截图（以及可选的文字提示，例如`--hint "在国内"`），让Gemini提取路牌、建筑、植被等地理线索，再通过Google Maps API工具（`geocode`、`reverse_geocode`、`search_places`、`street_view`、`roads`）多轮验证候选地点，最终输出结构化的经纬度、地区信息与置信度。

完整实现见仓库中的`agent.py`，以下提炼出最核心的循环骨架（省略命令行参数解析、图片读取与异常捕获等样板代码），重点展示三个关键机制——**工具执行与结果回填**、**多轮状态机与低置信度自反思**、以及**无工具兜底总结轮**：

```py
def dispatch_tool_call(function_call: types.FunctionCall) -> types.Part:
    """执行单个工具调用，并将结果封装为 FunctionResponse 回填上下文."""
    name, args = function_call.name, dict(function_call.args or {})
    func = TOOL_DISPATCH.get(name)
    result = func(**args) if func else {"error": f"未知工具: {name}"}
    return types.Part.from_function_response(name=name, response=result)

def run_agent(image_path: str, hint: str = "") -> dict:
    contents = [types.Content(role="user", parts=load_images(image_path) + [user_part])]
    final_result = None

    for round_num in range(1, config.MAX_TOOL_ROUNDS + 1):
        response = client.models.generate_content(
            model=config.MODEL_NAME, contents=contents, config=generate_config
        )
        model_parts = [p for c in response.candidates for p in c.content.parts]
        tool_calls = [p.function_call for p in model_parts if p.function_call]
        contents.append(types.Content(role="model", parts=model_parts))

        # 1. 有工具调用：本地执行后以 user 角色回填 FunctionResponse，继续下一轮
        if tool_calls:
            tool_parts = [dispatch_tool_call(fc) for fc in tool_calls]
            contents.append(types.Content(role="user", parts=tool_parts))
            continue

        # 2. 无工具调用：提取 JSON，若置信度低于阈值则注入 REFLECTION_PROMPT 触发自反思
        result = extract_json_result(response.text or "")
        if result and result.get("lat") is not None:
            if result.get("confidence", 0) < config.CONFIDENCE_THRESHOLD and round_num < config.MAX_TOOL_ROUNDS:
                contents.append(types.Content(role="user", parts=[types.Part.from_text(text=REFLECTION_PROMPT)]))
                continue
            final_result = result
            break
        elif round_num < config.MAX_TOOL_ROUNDS:
            contents.append(types.Content(role="user", parts=[types.Part.from_text(text="请输出最终 JSON 结果。")]))

    # 3. 兜底总结轮：去掉 tools 配置，强制模型收敛并输出最终 JSON
    if final_result is None:
        contents.append(types.Content(role="user", parts=[types.Part.from_text(text="请直接输出最终 JSON，不要再调用工具。")]))
        response = client.models.generate_content(model=config.MODEL_NAME, contents=contents, config=no_tool_config)
        final_result = extract_json_result(response.text or "")
    return final_result or {"error": "未能生成有效的坐标结果"}
```

##### 执行轨迹与输出示例

运行`python agent.py screenshot.png --hint "在国内" -o result.json`时，终端会按轮次打印状态机推进过程：

```text
📷 加载图片... -> 🧠 Agent 开始分析...
  ── 第 1 轮 ──  提取截图线索 → 🔧 调用工具: search_places / geocode → 📎 回填结果
  ── 第 2 轮 ──  结合返回坐标交叉验证（若 confidence < 阈值，打印 ⚠️ 触发自我反思并追加 REFLECTION_PROMPT）
  ── 最终总结轮（如需兜底）──  移除 tools 权限，收敛出最终坐标 JSON
🎯 最终结果
```

仓库[`README.md`](https://github.com/Deepcity/Gemini-Tuxun-Agent/blob/main/README.md)给出的标准JSON输出示例如下（实际运行中可按需将终端日志或图寻落点截图补充于此）：

```json
{
  "lat": 39.9042,
  "lng": 116.4074,
  "country": "中国",
  "region": "北京市",
  "detail": "天安门广场附近",
  "confidence": 85,
  "reasoning": "路牌显示中文、蓝底白字路牌风格为中国国道标准..."
}
```

可以看到，`agent.py`本身并不做地理推理，它扮演的正是前文提到的**Orchestrator / Tool Runtime中间层**：一方面把工具返回结果以`role="user"`回填进`contents`上下文，另一方面用循环上限、置信度阈值与无工具兜底轮控制大模型的收敛边界。

## Gemini API核心能力拆解

### SDK（Software Development Kit）Details

这里采用 Google Gen AI SDK，相对应的有Claude SDK等。

> The **[Google Gen AI SDK](https://github.com/googleapis/python-genai)** provides a unified interface to [Gemini models](https://ai.google.dev/gemini-api/docs/models) through both the [Gemini Developer API](https://ai.google.dev/gemini-api/docs) and the Gemini API on [Vertex AI](https://cloud.google.com/vertex-ai/generative-ai/docs/overview). With a few exceptions, code that runs on one platform will run on both. This notebook uses the Developer API.

直接可以通过`pip`安装

```bash
%pip install -U -q 'google-genai>=1.51.0' # 1.51 is needed for Gemini 3 pro thinking levels support
```

#### Multi-turn chat

Basic Setting

```py
system_instruction = """
  You are an expert software developer and a helpful coding assistant.
  You are able to generate high-quality code in any programming language.
"""

chat_config = types.GenerateContentConfig(
    system_instruction=system_instruction,
)

chat = client.chats.create(
    model=MODEL_ID,
    config=chat_config,
)

response = chat.send_message("Write a function that checks if a year is a leap year.")

Markdown(response.text)
```

> [!note] 运行输出（`gemini-3.1-flash-lite`）
>
> 模型首先给出闰年判定规则（能被4整除、但不能被100整除，除非能被400整除），随后分别提供了Python、JavaScript、Java与C++实现：
>
> - **Python**：`def is_leap_year(year): return (year % 4 == 0 and year % 100 != 0) or (year % 400 == 0)`（并附带`2000 -> True`、`1900 -> False`、`2024 -> True`测试示例）。
> - **JavaScript / Java / C++**：同样以`isLeapYear(year)`实现，并逐条拆解`year % 4 == 0`、`year % 100 != 0`与`year % 400 == 0`三条逻辑分支。

#### Save and resume a chat

Python SDK中的大多数对象都实现为Pydantic模型。由于Pydantic具备完整的序列化与反序列化能力，可以配合`TypeAdapter`将多轮对话历史持久化为JSON并随时恢复。

> [Models - Pydantic Validation](https://docs.pydantic.dev/latest/concepts/models/)

```py
from pydantic import TypeAdapter

# Chat history is a list of Content objects. A TypeAdapter can convert to and from
# these Pydantic types.
history_adapter = TypeAdapter(list[types.Content])

# Use the chat object from the previous section and serialize it to JSON.
chat_history = chat.get_history()
json_history = history_adapter.dump_json(chat_history)

# Convert the JSON back to the Pydantic schema.
history = history_adapter.validate_json(json_history)

# Now load a new chat session using the JSON history.
new_chat = client.chats.create(
    model=MODEL_ID,
    config=chat_config,
    history=history,
)

response = new_chat.send_message("What was the name of the function again?")
Markdown(response.text)
```

> [!note] 运行输出（`gemini-3.1-flash-lite`）
>
> 序列化首轮2条消息（`user` + `model`）得到`2,851`字节JSON，反序列化恢复至`new_chat`后提问，模型准确回忆出上一轮的函数名：
>
> - *In the examples I provided, I named the function **`is_leap_year`** (or `isLeapYear` in camelCase, which is standard for JavaScript/Java).*
> - 并列出各语言对应名称：**Python** `is_leap_year`，**JavaScript / Java / C++** `isLeapYear`。

#### Structured Output

格式化输出，这部分一般用于自动化与子代理等场景。

```py
from pydantic import BaseModel
import json

class Recipe(BaseModel):
    recipe_name: str
    recipe_description: str
    recipe_ingredients: list[str]

response = client.models.generate_content(
    model=MODEL_ID,
    contents="Provide a popular cookie recipe and its ingredients.",
    config=types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=Recipe,
    ),
)

print(json.dumps(json.loads(response.text), indent=4))
```

> [!note] 运行输出（`gemini-3.1-flash-lite`）
>
> 返回结果严格满足`Recipe`的Pydantic Schema，反序列化后的JSON字段如下：
>
> - **`recipe_name`**：`"Classic Chocolate Chip Cookies"`
> - **`recipe_description`**：`"A timeless recipe for chewy, buttery chocolate chip cookies with crisp edges and soft centers."`
> - **`recipe_ingredients`**（共9项）：`"1 cup unsalted butter, softened"`、`"3/4 cup granulated sugar"`、`"3/4 cup packed brown sugar"`、`"2 large eggs"`、`"1 teaspoon vanilla extract"`、`"2 1/4 cups all-purpose flour"`、`"1 teaspoon baking soda"`、`"1/2 teaspoon salt"`、`"2 cups semi-sweet chocolate chips"`。

#### Generate content stream

内容流，这部分一般与直接交互的部分相关

```py
for chunk in client.models.generate_content_stream(
    model=MODEL_ID,
    contents="Tell me a story about a lonely robot who finds friendship in a most unexpected place."
):
  print(chunk.text, end="")
```

> [!note] 运行输出（`gemini-3.1-flash-lite`）
>
> 响应共分**41个chunk**流式到达，终端逐片段实时拼接出一篇关于废品场机器人Unit 734（"Seven"）与寄居废料壳的发光小螃蟹（"Click"）建立友谊的短篇故事：
>
> - **开篇片段**：*Unit 734, known to itself simply as "Seven," lived in the Silence... Seven’s directive was simple: Sort. Stack. Salvage. It had been doing this for eighty-two years.*
> - **结尾收束**：沙尘暴降温夜里Seven绕过自身功耗限制为Click取暖，指令从*Sort. Stack. Salvage.*变为*Protect.*，首次进入休眠状态。

#### Send asynchronous requests

`google-genai` SDK通过`client.aio`暴露了与同步接口对应的异步方法（如`client.aio.models.generate_content`），适合高并发输入/输出（Input/Output, I/O）请求以及与`asyncio`事件循环协同（下文MCP调用示例中也会直接用到`client.aio`）。相关参考文档如下：

- [Google Gemini API Cookbook — Get Started（Send asynchronous requests）](https://github.com/google-gemini/cookbook/blob/main/quickstarts/Get_started.ipynb)
- [Google Gen AI Python SDK — `client.aio`异步调用说明](https://github.com/googleapis/python-genai#generate-content-asynchronous-non-streaming)
- [Python官方`asyncio`文档](https://docs.python.org/3/library/asyncio.html)

### Grounding

#### Online Search(Google for gemini)

直接在config中增加tools即可

```py
from IPython.display import Markdown, HTML, display

response = client.models.generate_content(
    model=MODEL_ID,
    contents="Who's the current Magic the gathering world champion?",
    config={"tools": [{"google_search": {}}]},
)

# print the response
display(Markdown(f"**Response**:\n {response.text}"))
# print the search details
print(f"Search Query: {response.candidates[0].grounding_metadata.web_search_queries}")
# urls used for grounding
print(f"Search Pages: {', '.join([site.web.title for site in response.candidates[0].grounding_metadata.grounding_chunks])}")

display(HTML(response.candidates[0].grounding_metadata.search_entry_point.rendered_content))
```

> [!note] 运行输出（`gemini-3.1-flash-lite`，2026年12月实测）
>
> - **Response**：The current Magic: The Gathering World Champion is **Stefan Schütz**. He won the title at the Magic World Championship 32, held in Atlanta, Georgia, in November 2026, where he defeated Eduardo Sajgalik with a 3–0 sweep in the finals.（注：2026年3月原Colab运行该单元时，搜索返回的是当时的卫冕冠军**Seth Manfield**，体现了在线搜索接地对时效信息的实时更新。）
> - **Search Query**：`['current Magic the Gathering world champion']`
> - **Search Pages**：`magic.gg, polkastarter.com, youtube.com`
> - **Search Entry Point**：同时返回Google Search推荐跳转超文本标记语言（HyperText Markup Language, HTML）组件（4,504字符）。

#### Google Maps

```py
from google import genai
from google.genai import types
from google.colab import userdata
from IPython.display import Markdown

# 初始化客户端
GOOGLE_API_KEY = userdata.get('GOOGLE_API_KEY')
client = genai.Client(api_key=GOOGLE_API_KEY)
MODEL_ID = "gemini-2.5-flash" # 使用 latest 后缀确保指向有效模型

response = client.models.generate_content(
    model=MODEL_ID,
    contents="Do any cafes around here do a good flat white? I will walk up to 20 minutes away",
    config=types.GenerateContentConfig(
        tools=[types.Tool(google_maps=types.GoogleMaps())],
        tool_config=types.ToolConfig(
            retrieval_config=types.RetrievalConfig(
                lat_lng=types.LatLng(latitude=40.7680797, longitude=-73.9818957) # Columbus Circle in New York
            )
        ),
    ),
)
display(Markdown(f"### Response\n {response.text}"))
```

2026年3月预览期测试时该能力仅在`gemini-2.5-flash`上可用；截至2026年12月复测，除`gemini-2.5-flash`外，正式版`gemini-3.1-flash-lite`与`gemini-helium`也均已支持Maps Grounding。

> [!note] 运行输出（Columbus Circle周边，`gemini-2.5-flash` / `gemini-3.1-flash-lite`实测）
>
> 以纽约Columbus Circle（`40.7680797, -73.9818957`）为圆心检索步行20分钟内的flat white咖啡馆，模型结合Google Maps商家数据与评价（返回15条Maps接地片段）推荐了如下地点：
>
> - **Bird & Branch Coffee Roasters**（359 W 45th St）：以细腻奶泡与精品特调见长，flat white口碑稳定。
> - **Ground Central Coffee Company**（888 8th Ave）：环境舒适，提供顺滑flat white与多种植物奶选项。
> - **Masseria Caffè**（891 9th Ave）：意式咖啡馆，浓缩咖啡与flat white评价可靠。
> - **Down Under Coffee**（1000 8th Ave）：澳式风格咖啡店，flat white为主打并配有烘焙点心。
>
> 同题在`gemini-3.1-flash-lite`（返回4家咖啡馆与13条Maps片段，含**Weill Café**）及`gemini-helium`（返回6家含评分与营业时间的咖啡馆及6条Maps片段）上均正常返回接地结果。

#### URL Context

对于Google来说，Youtube的视频内容可以被接入大模型，多模态理解总结。

```py
response = client.models.generate_content(
    model=MODEL_ID,
    contents= types.Content(
        parts=[
            types.Part(text="Summarize this video of Google I/O 2025."),
            types.Part(
                file_data=types.FileData(file_uri='https://www.youtube.com/watch?v=LxvErFkBXPk')
            )
        ]
    )
)

display(Markdown(response.text))
```

> [!note] 运行输出（YouTube视频总结，`gemini-3.1-flash-lite`）
>
> 模型直接解析Google I/O 2025主题演讲视频，归纳出核心发布内容：
>
> - **模型更新**：**Gemini 2.5 Pro**（引入Deep Think深度思考能力，强化编码与学习场景）与高效主力模型**Gemini 2.5 Flash**。
> - **Agent与搜索**：Gemini应用推出多步执行**Agent Mode**；Google Search引入**AI Mode**；**Gemini Live**支持摄像头与屏幕共享，**Project Astra**升级语音、记忆与电脑控制能力。
> - **创意与硬件**：推出图像模型**Imagen 4**、原生音画视频模型**Veo 3**、AI影视创作工具**Flow**以及**Android XR**智能眼镜计划。

同样的网站内容也是ok的

```py
prompt = """
  Compare recipes from https://www.food.com/recipe/homemade-cream-of-broccoli-soup-271210
  and from https://www.allrecipes.com/recipe/13313/best-cream-of-broccoli-soup/,
  list the key differences between them.
"""

tools = []
tools.append(types.Tool(url_context=types.UrlContext))

client = genai.Client(api_key=GEMINI_API_KEY)
config = types.GenerateContentConfig(
    tools=tools,
)

response = client.models.generate_content(
      contents=[prompt],
      model=MODEL_ID,
      config=config
)

display(Markdown(response.text))
```

> [!note] 运行输出（双网页食谱对比，`gemini-3.1-flash-lite`）
>
> 查看`url_context_metadata`可见：`food.com`页面抓取成功（`URL_RETRIEVAL_STATUS_SUCCESS`），而`allrecipes.com`返回抓取失败（`URL_RETRIEVAL_STATUS_ERROR`，2026年3月原Colab运行亦如此）。因此模型基于实抓的Food.com食谱与对Allrecipes经典做法的既有知识给出对比：
>
> - **增稠方式**：Food.com版本需另起锅用6汤匙黄油与2/3杯面粉炒制面糊（roux）再并入汤锅；Allrecipes版本通常在单锅内直接炒洋葱并混合奶液成糊。
> - **口感与乳制品**：Food.com保留整朵西兰花颗粒感并使用half-and-half；Allrecipes更偏顺滑浓稠，常用牛奶或淡奶油。
> - **可扩展性**：Food.com食谱偏基础底汤，评论常建议额外加入切达芝士或培根碎；Allrecipes定位更偏向一步到位的浓郁浓汤。

### Function calling

Function Call概念与Skill，MCP，Tools概念紧密相连，在当下2026.03，这个概念十分重要，因此这里单独列出。

在Google的cookbook的定义中这个概念是：

> [Function calling](https://ai.google.dev/gemini-api/docs/function-calling) lets you provide a set of tools that it can use to respond to the user's prompt. You create a description of a function in your code, then pass that description to a language model in a request. The response from the model includes:
>
> - The name of a function that matches the description.
> - The arguments to call it with.

Google就这一个功能给出了cookbook单独的一页[cookbook/quickstarts/Function_calling.ipynb at 74f3def60c36464a6d7e6a6c039c882436831480 · google-gemini/cookbook](https://github.com/google-gemini/cookbook/blob/74f3def60c36464a6d7e6a6c039c882436831480/quickstarts/Function_calling.ipynb)

一个简单的例子如下

```py
get_destination = types.FunctionDeclaration(
    name="get_destination",
    description="Get the destination that the user wants to go to",
    parameters={
        "type": "OBJECT",
        "properties": {
            "destination": {
                "type": "STRING",
                "description": "Destination that the user wants to go to",
            },
        },
    },
)

destination_tool = types.Tool(
    function_declarations=[get_destination],
)

response = client.models.generate_content(
    model=MODEL_ID,
    contents="I'd like to travel to Paris.",
    config=types.GenerateContentConfig(
        tools=[destination_tool],
        ),
)

response.candidates[0].content.parts[0].function_call
```

基本上这个程序的输出如下

```shell
FunctionCall(
  args={
    'destination': 'Paris'
  },
  id='nn5oo26g',
  name='get_destination'
)
```

#### Function calling with MCP

上面通过手写`types.FunctionDeclaration`注册工具适合单个简单函数，但一旦接入大量外部服务或跨多个模型客户端复用，为每个客户端重复编写工具Schema与调用适配层就难以维护。为此，`google-genai` SDK支持直接把模型上下文协议（Model Context Protocol, MCP）的`ClientSession`传入`tools=[session]`，由SDK自动发现远端工具定义并处理工具调用。

**什么是MCP，它解决什么问题？** MCP是由Anthropic发起并面向社区开源的客户端-服务端标准协议，用于统一大模型应用与外部数据源、工具之间的接入方式。服务端通过标准接口对外暴露三类原语——可执行动作的`Tools`、可读上下文的`Resources`以及复用模板的`Prompts`，客户端无需关心底层实现即可即插即用，从而避免多客户端与多服务之间的重复胶水开发。协议目前定义了两种标准传输方式：面向本地进程通信的标准输入输出（Standard Input/Output, stdio），以及面向网络服务的流式超文本传输协议（Streamable Hypertext Transfer Protocol, Streamable HTTP）。

下面基于微软[MCP for Beginners](https://github.com/microsoft/mcp-for-beginners?tab=readme-ov-file)引用的官方[MCP Python SDK](https://github.com/modelcontextprotocol/python-sdk)，搭建一个最小可运行的本地MCP服务端示例。先用`uv`初始化一个名为`mcp-server-demo`的本地Python项目并安装`mcp[cli]`依赖，用来承载官方快速上手脚本`fastmcp_quickstart.py`（上游仓库路径为`examples/snippets/servers/fastmcp_quickstart.py`）。该脚本会在本地`http://127.0.0.1:8000/mcp`暴露一个仅接受整数参数的加法工具`add(a: int, b: int)`、一个动态问候资源`greeting://{name}`以及一个问候提示词模板`greet_user`。

将下文代码保存为`mcp-server-demo/fastmcp_quickstart.py`后，按如下命令初始化并启动服务：

```shell
uv init mcp-server-demo
cd mcp-server-demo
uv add "mcp[cli]"
uv run fastmcp_quickstart.py
```

`fastmcp_quickstart.py`文件内容如下：

```python
"""
FastMCP quickstart example.

Run from the repository root:
    uv run examples/snippets/servers/fastmcp_quickstart.py
"""

from mcp.server.fastmcp import FastMCP

# Create an MCP server
mcp = FastMCP("Demo", json_response=True)


# Add an addition tool
@mcp.tool()
def add(a: int, b: int) -> int:
    """Add two numbers"""
    return a + b


# Add a dynamic greeting resource
@mcp.resource("greeting://{name}")
def get_greeting(name: str) -> str:
    """Get a personalized greeting"""
    return f"Hello, {name}!"


# Add a prompt
@mcp.prompt()
def greet_user(name: str, style: str = "friendly") -> str:
    """Generate a greeting prompt"""
    styles = {
        "friendly": "Please write a warm, friendly greeting",
        "formal": "Please write a formal, professional greeting",
        "casual": "Please write a casual, relaxed greeting",
    }

    return f"{styles.get(style, styles['friendly'])} for someone named {name}."


# Run with streamable HTTP transport
if __name__ == "__main__":
    mcp.run(transport="streamable-http")
```

通过**MCP Inspector**访问mcp服务方式如下：

```shell
npx -y @modelcontextprotocol/inspector
```

值得注意的是这里通过`Via Proxy`才能正常链接，原因可以自行询问AI，比较复杂。

![MCP Inspector 通过代理访问本地 MCP 服务的界面](https://files.seeusercontent.com/2026/03/14/sl8C/20260314154122.png)

效果类似上图

这里基本上可以访问所有mcp中的组件，例如Resources、Prompt、以及Tools等。用于调试MCP。

```py
import asyncio
import os

from google import genai
from google.genai import types
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

async def main():
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

    async with streamable_http_client("http://127.0.0.1:8000/mcp") as (read, write, _):
        async with ClientSession(read, write) as session:
            await session.initialize()

            tools = await session.list_tools()
            print("MCP tools:", [t.name for t in tools.tools])

            response = await client.aio.models.generate_content(
                model="gemini-2.5-flash",
                contents="请调用 add 工具计算 9.9 + 9.11，只返回结果。",
                config=types.GenerateContentConfig(
                    tools=[session],
                    temperature=0,
                ),
            )

            print(response.text)

if __name__ == "__main__":
    asyncio.run(main())
```

在MCP服务启动后直接运行这份脚本，即可通过Gemini调用`add`工具：

> [!note] 运行输出
>
> - `MCP tools: ['add']`
> - `add 工具只接受整数，无法计算 9.9 + 9.11。`

当然可以把`contents`里的数字改成整数来得到正常结果；这里特意传入浮点数，正是为了观察Schema校验与大模型如何配合处理非法参数。

在**MCP Inspector**中查看`add`工具的Output Schema可见：

```json
{
  "type": "object",
  "properties": {
    "result": {
      "title": "Result",
      "type": "integer"
    }
  },
  "required": [
    "result"
  ],
  "title": "addOutput"
}
```

在Inspector中手动测试不同输入时，返回对比非常直观：

> [!note] 运行输出（MCP Inspector实测）
>
> - **合法整数输入（`a=1, b=1`）**：返回`{"result": 2}`。
> - **非法浮点输入（`a=9.9, b=9.11`）**：直接被服务端Pydantic参数校验拦截——`Error executing tool add: 2 validation errors for addArguments`（字段`a`与`b`均触发`int_from_float`错误：`Input should be a valid integer, got a number with a fractional part`）。

可见大模型在其中的角色。而MCP不仅仅在于对大模型已有能力的精确重放，而且在于扩展大模型的智能边界。不过涉及到的MCP更为复杂。

> 现在2026.03逐渐有人认为Tools（Grounding），RAG，MCP等都是一种Skill，大模型的能力不仅取决于Foundation Model更取决于Agentic System。AKA. “Models VS Systems”
>
> ***到底是处在那个职位的人能力更强还是那个职位的资源造就了那个人？***时间会给出答案。

虽然这里主要使用gemini，但值得注意的是Claude在这方面属于首创，Claude的MCP能力毫无疑问的更强。

更多function call详见[cookbook/quickstarts/Function_calling.ipynb at 74f3def60c36464a6d7e6a6c039c882436831480 · google-gemini/cookbook](https://github.com/google-gemini/cookbook/blob/74f3def60c36464a6d7e6a6c039c882436831480/quickstarts/Function_calling.ipynb)

### Code execution

在请求配置中启用`ToolCodeExecution`工具后，Gemini不再仅靠纯自回归预测直接“心算”答案，而是可以在Google托管的Python沙箱环境中自动编写并执行代码，再根据实际运行结果生成最终回复。这类能力特别适合解决大模型纯文本推理容易出错的精确计算、字符统计（例如经典问题：数出`strawberry`里有几个字母`r`）以及数据处理与绘图任务。

下面代码开启代码执行工具后，按顺序遍历响应中的各个`part`，分别渲染四种不同类型的返回片段：`part.text`（模型的说明与最终结论）、`part.executable_code`（模型生成的Python脚本源码）、`part.code_execution_result`（沙箱实际执行的标准输出）以及`part.inline_data`（脚本生成的图表等内联二进制图像数据）：

```py
from IPython.display import Image, Markdown, Code, HTML

response = client.models.generate_content(
    model=MODEL_ID,
    contents="Generate and run a script to count how many letter r there are in the word strawberry",
    config = types.GenerateContentConfig(
        tools=[types.Tool(code_execution=types.ToolCodeExecution)]
    )
)

for part in response.candidates[0].content.parts:
  if part.text is not None:
    display(Markdown(part.text))
  if part.executable_code is not None:
    code_html = f'{part.executable_code.code}'
    display(HTML(code_html))
  if part.code_execution_result is not None:
    display(Markdown(part.code_execution_result.output))
  if part.inline_data is not None:
    display(Image(data=part.inline_data.data, format="png"))
  display(Markdown("---"))
```

> [!note] 运行输出
>
> - **沙箱生成并执行的脚本（`executable_code`）**：定义`word = "strawberry"`，调用`count = word.lower().count('r')`并打印单词与计数结果。
> - **沙箱标准输出（`code_execution_result`）**：`The word is: strawberry` / `The number of 'r's is: 3`。
> - **模型最终回答（`text`）**：*There are 3 letter "r"s in the word "strawberry".*（并附上用于验证的脚本与上述输出）。

![Gemini Code Execution 返回脚本执行结果的界面截图](https://files.seeusercontent.com/2026/03/14/7gFr/20260314162006.png)

### Use context caching

包含好几个步骤

```py
import requests
import pathlib

system_instruction = """
  You are an expert researcher who has years of experience in conducting systematic literature surveys and meta-analyses of different topics.
  You pride yourself on incredible accuracy and attention to detail. You always stick to the facts in the sources provided, and never make up new facts.
  Now look at the research paper below, and answer the following questions in 1-2 sentences.
"""

urls = [
    'https://storage.googleapis.com/cloud-samples-data/generative-ai/pdf/2312.11805v3.pdf',
    "https://storage.googleapis.com/cloud-samples-data/generative-ai/pdf/2403.05530.pdf",
]

# Download files
pdf_bytes = requests.get(urls[0]).content
pdf_path = pathlib.Path('2312.11805v3.pdf')
pdf_path.write_bytes(pdf_bytes)

pdf_bytes = requests.get(urls[1]).content
pdf_path = pathlib.Path('2403.05530.pdf')
pdf_path.write_bytes(pdf_bytes)

# Upload the PDFs using the File API
uploaded_pdfs = []
uploaded_pdfs.append(client.files.upload(file='2312.11805v3.pdf'))
uploaded_pdfs.append(client.files.upload(file='2403.05530.pdf'))
```

初始化环境，注意这里的client是这样一个东西

| client | Client |      | <google.genai.client.Client object at 0x79f047b276b0> |
| ------ | ------ | ---- | ----------------------------------------------------- |

```py
# Create a cache with a 60 minute TTL
cached_content = client.caches.create(
    model=MODEL_ID,
    config=types.CreateCachedContentConfig(
      display_name='research papers', # used to identify the cache
      system_instruction=system_instruction,
      contents=uploaded_pdfs,
      ttl="3600s",
  )
)

cached_content
```

缓存内容，这里设置了60分钟的时间限制，输出是

> ```shell
> CachedContent(
>   create_time=datetime.datetime(2026, 3, 14, 8, 22, 46, 913869, tzinfo=TzInfo(0)),
>   display_name='research papers',
>   expire_time=datetime.datetime(2026, 3, 14, 9, 22, 45, 707549, tzinfo=TzInfo(0)),
>   model='models/gemini-3.1-flash-lite-preview',
>   name='cachedContents/b90juwfvlg3kdar3w6qe2ok1ahnjnchw2wma5x4r',
>   update_time=datetime.datetime(2026, 3, 14, 8, 22, 46, 913869, tzinfo=TzInfo(0)),
>   usage_metadata=CachedContentUsageMetadata(
>     total_token_count=93601
>   )
> )
> ```

如果要打印可用的缓存，如下：

```py
for cache in client.caches.list():
  print(cache)
```

从大模型中使用缓存，如下：

```py
response = client.models.generate_content(
  model=MODEL_ID,
  contents="What is the research goal shared by these research papers?",
  config=types.GenerateContentConfig(cached_content=cached_content.name)
)

Markdown(response.text)
```

删除缓存，如下

```py
result = client.caches.delete(name=cached_content.name)
```

### Get embeddings

快速使用一下

```py
EMBEDDING_MODEL_ID = "gemini-embedding-2-preview" # @param ["gemini-embedding-001", "gemini-embedding-2-preview"] {"allow-input":true, isTemplate: true}
response = client.models.embed_content(
    model=EMBEDDING_MODEL_ID,
    contents=[
        "How do I get a driver's license/learner's permit?",
        "How do I renew my driver's license?",
        "How do I change my address on my driver's license?"
        ],
)

print(response.embeddings)
```

输出：

```py
[ContentEmbedding(
  values=[
    -0.0051073395,
    -0.008700113,
    0.012337968,
    0.015490749,
    0.013524115,
    <... 3067 more items ...>,
  ]
), ContentEmbedding(
  values=[
    0.0047399383,
    -0.02839862,
    0.0027905644,
    -0.00028191903,
    0.00090539997,
    <... 3067 more items ...>,
  ]
), ContentEmbedding(
  values=[
    -0.00050140853,
    -0.015329912,
    0.008328494,
    0.0022835443,
    -0.0013814081,
    <... 3067 more items ...>,
  ]
)]
```

### Multimodel embeddings

```shell
wget -O cat.png https://storage.googleapis.com/generativeai-downloads/cookbook/image_out/cat.png -q
```

![用于多模态 embedding 示例的一张猫图片](https://files.seeusercontent.com/2026/03/14/7kTi/20260314163127.png)

这只猫大概长这样，通过下面代码embedding后：

```py
MULTIMODAL_EMBEDDING_MODEL_ID = "gemini-embedding-2-preview"

with open('cat.png', 'rb') as f:
    image_bytes = f.read()

result = client.models.embed_content(
    model=MULTIMODAL_EMBEDDING_MODEL_ID,
    contents=[
        types.Part.from_bytes(
            data=image_bytes,
            mime_type='image/png',
        ),
    ]
)

print(result.embeddings)
```

长这样：

```shell
[ContentEmbedding(
  values=[
    -0.03043109,
    0.0007975412,
    -0.008700044,
    -0.018453216,
    0.00257871,
    <... 3067 more items ...>,
  ]
)]
```

### Other

剩下的基本讲了一下thought level的概念以及thought signatures的概念，基本上就是让模型思考多长，以及将思考加入上下文避免重复思考。

这里有一个有意思的点，Google（Maybe其他人）最近发了一篇文章，基本是说超长的思考并不能使问题得到有效的解决，应该关注有效的思考，具体方法是关注神经网络激活模式与推理进程之间的关系。

## Q&As

Q：在Function Call与大模型之间的中间层其实较难理解，理性的想，大模型的输出应该是不确定的，怎样判断大模型需要调用tools，或者说，大模型是怎样调度程序的？

A: **计算机的大多数问题都可以通过加一个中间层解决。**这里也是一样的，只是在大模型和Skill之间加了一层编排器（orchestrator / runtime / agent loop）。

**大模型本身并不真的“执行工具”**，大模型本质上只会做一件事：

**根据上下文，生成最可能的下一段输出。**

当你给它加上 function calling 能力后，它依然没有突然变成操作系统或解释器。它只是学会了输出一种**特殊格式**，例如：

- 普通自然语言回答
- 或者一个结构化的“我要调用某个工具”的请求

例如前面对于json格式数据的输出。

当模型输出了一个工具调用请求后，外面的宿主程序会做这些事：

1. 检查这是不是一个合法的 tool call
2. 检查参数是否符合 schema
3. 真正执行对应函数 / API / MCP tool
4. 把执行结果再喂回模型
5. 让模型继续决定下一步

也就是说，实际过程更像：

**模型提议 → 中间层校验 → 外部程序执行 → 结果回填 → 模型继续推理**

---

这里又引入了一个核心问题：**模型到底是怎么“知道”什么时候该直接回答、什么时候该调用工具的？工程上除了“多写提示词”，到底有没有硬约束？**

答案需要拆成**软引导**与**硬约束**两层来看：

**1. 软引导：后训练工具调用能力 + 四类上下文信号**

现代大模型在后训练阶段已经专门针对工具调用做过大量指令微调与强化学习，使其学会把“自身知识不足或需要外部动作”的意图映射为结构化工具调用；在此基础上，请求上下文中的四类信号共同引导它做决策：

1. **系统提示词 / 开发者提示词**：明确任务边界与触发规则（例如“涉及实时天气或地点核验时，必须先调用对应工具，不得凭空猜测”）；
2. **工具描述（Tool Schema）**：每个工具的名称、用途说明、参数名与字段描述都会拼接进上下文，模型据此判断“当前诉求与哪个工具的语义最匹配”以及该如何填参；
3. **结构化输出协议**：接口约定工具调用专用的结构化消息格式，将“自然语言回复”与“发起函数调用”在表示形式上清晰区分开；
4. **多轮闭环反馈**：工具执行结果（或参数报错信息）会持续回填进历史上下文，使模型能基于已获取的外部事实决定继续调用下一个工具，还是收敛为最终自然语言回答。

**2. 硬约束：解码期受限解码 + 运行时外层拦截**

认为“与模型交互只能靠拼上下文、不存在任何硬限制”其实并不准确。在真实API工程体系中，至少存在两道硬边界（再配合采样参数收敛随机性）：

1. **推理层受限解码（Constrained Decoding）**：服务端在Token采样阶段可直接屏蔽不合法的候选Token，从输出空间上强制合规——例如通过`response_schema`强制输出符合指定JSON Schema，或通过`tool_config`配置强制工具选择模式（如Gemini的`FunctionCallingConfig(mode="ANY")`），强迫模型本轮必须从允许列表中发起工具调用而不能输出普通文本；
2. **运行时外层校验与重试（Orchestrator / Policy）**：模型输出工具调用后，宿主程序仍需在执行前做确定性的Schema与权限校验；若参数缺失、类型非法或越权，编排层可直接拒绝执行并把结构化报错回填上下文触发重试或终止；
3. **降低采样随机性**：在工具调度与结构化输出场景下调低`temperature`（如设为`0`或`0.2`）与`top_p`，进一步压缩尾部随机采样导致的格式偏移或误调用。

---

Q：靠外层Schema / Policy层层把关，会不会反而把大模型“卡死”在反复报错与重试里？实际工程中，大模型对Structured Output的指令遵循度到底有多高？当输出依然出现结构漂移或语义幻觉时，又该如何拆解与评估？

A：要回答“会不会被校验层卡死”，首先要拆清三个不同层次的正确性：**格式合法** ≠ **Schema合规** ≠ **语义正确**。

在真实生产环境中，这三类失败往往彼此独立、对应的工程解法也完全不同：模型可能输出了语法合法的JSON却缺少必填字段；也可能字段与类型完全通过Schema校验，但填进去的值本身存在事实幻觉；甚至参数结构完全合规，却选错了不该调用的工具。因此主流厂商都在显式区分“提示词层软约定”与“受限解码层强保证”——例如OpenAI已把`json_object`归为较旧方式，推荐优先使用绑定JSON Schema的`json_schema`（Structured Outputs）；Anthropic也将普通提示词技巧与保证Schema的Structured Outputs / Strict Tool Use明确区分。

评估模型在结构化输出与工具调用中的真实可靠性时，通常将上述问题拆解为**四个核心指标**：

**语法合法率**
 输出能否被解析为目标格式。
 例如 JSON 能否 `json.loads()` 成功。

**Schema 遵从率**
 解析成功后，是否通过 JSON Schema 校验。
 这是最核心的“Structured Output 遵从概率”。

**一次成功率 First-pass success**
 不做 repair / retry 时，首次就合法且通过 schema 的比例。
 这个指标最贴近真实生产系统成本。

**任务正确率 Task correctness**
 即使结构正确，字段内容是否语义正确。
 JSONSchemaBench 也把评估拆成效率、coverage、quality 三类，并专门强调“结构合规”和“下游任务质量”要分开看。

如果想要测试现在AI的这四个指标，可以让AI vibe coding一个实验，也可以直接通过Gemini API运行下面的实验：

[Deepcity/gemini_structured_output_benchmark: Structured Output evaluation with Gemini](https://github.com/Deepcity/gemini_structured_output_benchmark)

对于Gemini-2.5-flash这个Schema、First-Pass、Final成功率结果大概是

![Gemini 2.5 Flash 在结构化输出评测中的合规率图表](https://files.seeusercontent.com/2026/03/15/gYi6/20260315144507.png)

对于Gemini-3.1-pro-preview这个结果是

![Gemini 3.1 Pro Preview 在结构化输出评测中的合规率图表](https://files.seeusercontent.com/2026/03/15/Cq8l/20260315151958.png)

最初看到这组对比图时，很难理解为什么更强的`gemini-3.1-pro-preview`在后三种策略上的成功率反而远低于`gemini-2.5-flash`，甚至曾怀疑是缓存或上下文污染所致，且翻看运行日志时还会见到若干看似失败、但`error_type`为`null`的记录。后续对仓库中已提交的全部**264条原始日志**（`runs/demo`的132条`gemini-2.5-flash`记录与`runs/demo-3.1`的132条`gemini-3.1-pro-preview`记录）进行逐条复盘，并结合受控消融实验后，可以明确排除缓存与上下文干扰，根因集中在以下三个机制：

1. **主因：思考token与最终输出共享`max_output_tokens=512`配额。** 该基准的命令行界面（Command-Line Interface, CLI）入口`cli.py`默认设置了`--max-output-tokens 512`，且未传入`thinking_config`。在Gemini API中，`max_output_tokens`同时约束内部思考token（`thoughts_token_count`）与最终可见输出token（`candidates_token_count`）之和。核查全部264条原始记录可知，真正的Schema校验失败（`schema_error`）与语义错误（`semantic_ok=False`）均为**0次**；`gemini-3.1-pro-preview`在`prompt_json`（18/18）、`structured_output`（15/15）与`repair_once`（15/15）上的全部失败均源自`finish_reason="MAX_TOKENS"`截断导致的`parse_error`（例如输出在`{"invoice_id":"INV-10`处被中途截断）。这是因为`gemini-3.1-pro-preview`默认思考更深，中位思考token高达**440–474**（最高**490**），在512配额下仅剩**7–48**个token留给JSON正文；而`gemini-2.5-flash`中位思考token仅**119–186**，只有最长的`action_plan`任务会撞上限。`repair_once`在17次修复中仍有15次失败（最终仅从48.5%微升至54.5%），也是因为二次修复请求沿用了同样的512上限，再次被思考token耗尽。
2. **为何`function_call_any`反而达到90.9%（30/33）？** 一方面，工具调用路径下模型的思考开销显著更低：`gemini-3.1-pro-preview`在`function_call_any`上的中位思考token为**348**（文本JSON路径为440–474），在2026年12月的4096额度实测中，`gemini-4-neon`（146 vs 398/430）与`gemini-helium`（146 vs 519/467）同样呈现约**3倍**差距；另一方面，2026年3月日志显示，`mode="ANY"`下有**9条**触顶`MAX_TOKENS`的请求由服务端触发了内部续写补偿（`prompt_token_count`精准增加**487–490**、累计思考token升至**542–852**），最终仍返回了完整合法的函数调用，仅输出最长的`action_plan`（`plan_002`）触发`MALFORMED_FUNCTION_CALL`（记为`missing_function_call`）。
3. **为何日志中会出现`error_type: null`却像失败样本？** 全部264条原始记录中，**0条**存在`final_ok=False`且`error_type=null`（所有最终失败均明确记录了`parse_error`或`missing_function_call`）。造成误解的是两处日志记录细节：其一，`experiment.py`的`_result_payload`在`repair_once`首轮截断失败、次轮修复成功时（如`weather_003`与`feedback_001`），保留了`first_pass_ok: false`与残缺的`first_raw_text`，却直接用最终轮的`final_eval["error_type"]`（`null`）覆盖了首轮的`parse_error`；其二，`action_plan`任务未配置`gold`标准答案，`evaluator.py`因而记录`semantic_ok: null`（且`demo-3.1`中3条通过的`plan_001`记录同时带有`finish_reason: "MAX_TOKENS"`）。

**受控消融验证（2026年12月，`google-genai` 3.12.0，11任务×3策略）**：由于`gemini-3.1-pro-preview`已下线，在同属默认思考模型的`gemini-4-neon`与`gemini-helium`上复现上述实验（下表6组配置共198次调用，连同`gemini-2.5-flash`与`gemini-3.1-flash-lite`对照共363次调用，全程0次`schema_error`、0次接口异常、含`gold`样本100%语义正确），结果完整验证了上述因果链：

| 模型与配置 | `function_call_any` | `prompt_json` | `structured_output` | 中位思考token（工具 / 提示词 / 结构化） |
| --- | :---: | :---: | :---: | :---: |
| `gemini-4-neon`（`512`，默认思考） | 81.8%（9/11） | 54.5%（6/11） | 45.5%（5/11） | 148 / 476 / 478 |
| `gemini-4-neon`（`4096`，默认思考） | **100%**（11/11） | **100%**（11/11） | **100%**（11/11） | 146 / 398 / 430 |
| `gemini-4-neon`（`512`，`thinking_level="low"`） | **100%**（11/11） | 90.9%（10/11） | 81.8%（9/11） | 143 / 200 / 257 |
| `gemini-helium`（`512`，默认思考） | 81.8%（9/11） | 63.6%（7/11） | 63.6%（7/11） | 167 / 413 / 390 |
| `gemini-helium`（`4096`，默认思考） | **100%**（11/11） | **100%**（11/11） | **100%**（11/11） | 146 / 519 / 467 |
| `gemini-helium`（`512`，`thinking_level="minimal"`） | **100%**（11/11） | **100%**（11/11） | **100%**（11/11） | 未返回思考token |

> [!note] 工程启示
> 在评测思考模型的结构化输出能力时，必须将`max_output_tokens`与思考预算一并纳入显式控制变量（为思考过程与结构化正文预留充足上限，或按需下调思考档位），否则测到的只是思考耗尽引发的截断率，而非模型真实的Schema遵循能力。

## REFs

1. [google-gemini/cookbook: 使用 Gemini API 的示例和指南 --- google-gemini/cookbook: Examples and guides for using the Gemini API](https://github.com/google-gemini/cookbook/tree/main)
2. [Gemini models 文档](https://ai.google.dev/gemini-api/docs/models/gemini)
3. [Google AI Studio](https://aistudio.google.com/)
4. [提示设计策略  | Gemini API  | Google AI for Developers](https://ai.google.dev/gemini-api/docs/prompting-strategies?hl=zh-cn#model-parameters)
5. [Foundation model - Wikipedia](https://en.wikipedia.org/wiki/Foundation_model)
6. [Model Context Protocol - Wikipedia](https://en.wikipedia.org/wiki/Model_Context_Protocol)
7. [microsoft/mcp-for-beginners: This open-source curriculum introduces the fundamentals of Model Context Protocol (MCP) through real-world, cross-language examples in .NET, Java, TypeScript, JavaScript, Rust and Python. Designed for developers, it focuses on practical techniques for building modular, scalable, and secure AI workflows from session setup to service orchestration.](https://github.com/microsoft/mcp-for-beginners?tab=readme-ov-file)

