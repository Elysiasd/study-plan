export const nextSkills = [
  {
    id: "node-loop",
    day: 28,
    title: "Node 事件循环与微任务调度",
    questions: [
      {
        id: "loop-read-order",
        prompt: "在 Node 的 fs.readFile 回调里，先用 Promise.resolve().then(...) 记录甲，再用 process.nextTick(...) 记录乙，最后同步记录丙。三条记录按什么顺序出现？",
        options: [
          "丙、甲、乙",
          "丙、乙、甲",
          "乙、丙、甲",
        ],
        answer: 1,
        explanation: "同步代码先记录丙。这个 I/O 回调返回后，Node 先处理 nextTick 队列，再处理 Promise 微任务。乙虽然注册得晚，仍排在甲之前，但不会打断当前回调。",
      },
      {
        id: "loop-socket-check",
        prompt: "Node 在 poll 阶段收到一批网络数据。在这次 I/O 回调里，先用 setTimeout(fn, 0) 安排统计，再用 setImmediate(fn) 安排归档。回调返回后，哪个任务先执行？",
        options: [
          "统计先执行，因为延迟为 0 的定时器在当前回调结束时立即执行",
          "统计先执行，因为两个任务按注册顺序进入同一个队列",
          "归档先执行，因为本轮 poll 之后会先进入 check 阶段",
        ],
        answer: 2,
        explanation: "setImmediate 的回调在 check 阶段执行。在 poll 回调中注册的定时器要等到后续处理 timers 时才有机会执行。这里的先后取决于注册位置，不能照搬到脚本顶层。",
      },
    ],
    assessment: {
      id: "loop-index-batches",
      prompt: "索引服务把大文件拆成许多小批次，每批只计算 1 毫秒，结束时用 process.nextTick(runBatch) 续排下一批。构建期间，已到达的健康检查请求却迟迟没有响应。怎样让事件循环在批次之间有机会处理网络 I/O？",
      options: [
        "每批结束后用 setImmediate(runBatch) 续排下一批",
        "每批结束后用 queueMicrotask(runBatch) 续排下一批",
        "每批结束后用 Promise.resolve().then(runBatch) 续排下一批",
      ],
      answer: 0,
      explanation: "不断补充 nextTick 队列会让事件循环迟迟回不到 poll。换成连续补充微任务也有同样的问题。在 check 回调内再排的 setImmediate 要等下一轮执行，期间就有机会处理网络事件。",
    },
  },
  {
    id: "node-stream",
    day: 29,
    title: "Stream 背压与 SSE 转发",
    questions: [
      {
        id: "stream-export-drain",
        prompt: "Node 逐行导出表格，向正常打开的可写流写第 80 行时，write(row) 返回 false。后续没有错误或断连。为了遵守背压且不重不漏，生产者该怎么做？",
        options: [
          "暂停生产，等 drain 后从第 81 行继续写",
          "暂停生产，等 drain 后重新写第 80 行",
          "继续写完剩余行，等 drain 后再停止生产",
        ],
        answer: 0,
        explanation: "第 80 行已经交给可写流，false 提示生产者暂缓后续写入。重写会重复这一行，继续灌入则会让待写数据越积越多。drain 表示可以恢复写入。",
      },
      {
        id: "stream-sse-boundary",
        prompt: "SSE 网关要统计完整事件数。上游只发送带 data 字段的事件，行尾统一用 LF。解码后连续两块文本分别是 'data: A\\n' 和 '\\ndata: B\\n\\ndata: C\\n'，此前没有残留。处理每块文本时应分别新增几条完整事件？",
        options: [
          "第一块计 1，第二块再计 2，因为每行 data 都是一条完整事件",
          "第一块计 0，第二块计 2，保留 C 所在的行等待后续内容",
          "第一块计 1，第二块再计 1，因为每块文本对应一次事件推送",
        ],
        answer: 1,
        explanation: "SSE 用空行结束事件，网络分块不代表事件边界。第二块开头的换行补齐了 A 的空行，B 也有完整的空行。C 后只有一个换行，下一行仍可能属于同一事件。",
      },
    ],
    assessment: {
      id: "stream-dashboard-close",
      prompt: "每个监控页面都独占一条上游订阅。网关向页面转发 SSE 时因背压暂停了订阅，正等待 drain，页面却已关闭，响应流提前触发 close。订阅不会自动结束。此时该如何释放资源？",
      options: [
        "继续等 drain，收到后恢复订阅并发送最后一条事件再清理",
        "移除 drain 监听，保留暂停的订阅，等上游自然结束",
        "撤销待执行的恢复操作，取消该页的上游订阅并清理相关监听",
      ],
      answer: 2,
      explanation: "响应流已关闭，不能再指望 drain 唤醒转发逻辑。暂停只限制数据流动，不会释放订阅。关闭路径需要主动取消这条独占订阅，并防止残留回调再次恢复它。",
    },
  },
  {
    id: "node-promise",
    day: 30,
    title: "Promise 组合与请求取消",
    questions: [
      {
        id: "promise-inspection-results",
        prompt: "巡检程序并发检查甲、乙、丙三个站点。乙最先拒绝，丙和甲随后依次成功。需要等三项都结束，按甲、乙、丙的顺序保留每项的成功值或失败原因。直接使用哪种组合？",
        options: [
          "Promise.all([甲, 乙, 丙])",
          "Promise.race([甲, 乙, 丙])",
          "Promise.allSettled([甲, 乙, 丙])",
        ],
        answer: 2,
        explanation: "allSettled 等待全部输入落定，按输入顺序返回带 status 的记录，乙的失败原因在第二项的 reason 中。all 遇到乙的拒绝就会拒绝，race 也会直接采用最先落定的乙的结果。",
      },
      {
        id: "promise-mirror-race",
        prompt: "两个镜像的下载任务已同时启动，程序直接等待 Promise.race([主站, 备用站])。主站在 20 毫秒时因网络错误拒绝，备用站在 60 毫秒时成功。没有额外的取消逻辑，程序会观察到什么？",
        options: [
          "约 20 毫秒时组合就拒绝，备用站的下载仍会继续",
          "约 60 毫秒时组合成功，因为 race 只采用最先成功的结果",
          "约 20 毫秒时组合就拒绝，race 同时中止备用站的下载",
        ],
        answer: 0,
        explanation: "race 采用第一个落定的结果，拒绝也算。备用站稍后成功不能改变组合的结果。race 只决定等待哪个结果，不负责取消其他任务。",
      },
    ],
    assessment: {
      id: "promise-map-cancel",
      prompt: "地图编辑器用 Promise.all 等待本轮的六个 fetch 请求。切换图层时要主动中止本轮尚未完成的请求，且下一轮仍能正常加载。控制器应如何使用？",
      options: [
        "每轮新建控制器，只把 signal 作为 Promise.all 的第二个参数，切换时调用 abort()",
        "每轮新建控制器，把同一个 signal 传给本轮六个 fetch，切换时调用旧控制器的 abort()",
        "所有轮次共用一个控制器，把 signal 传给每个 fetch，切换时调用 abort() 后继续复用",
      ],
      answer: 1,
      explanation: "要让执行请求的 fetch 收到取消信号。Promise.all 不会把额外参数转交给输入任务。旧信号一旦中止就不能复位，下一轮必须用新信号，并妥善处理旧请求因取消产生的拒绝。",
    },
  },
  {
    id: "container-isolation",
    day: 31,
    title: "容器的 namespace 隔离与 cgroup 资源限制",
    questions: [
      {
        id: "isolation-process-view",
        prompt: "运维人员确认，同一个 Linux 服务进程在宿主机上显示为 PID 8421，在容器里却显示为 PID 1。哪种机制能直接解释这两个编号？",
        options: [
          "CPU cgroup 给每组进程从 1 开始分配调度编号",
          "PID namespace 让同一进程在不同层级拥有不同的进程号",
          "挂载 namespace 改变了进程的工作目录，从而重新分配进程号",
        ],
        answer: 1,
        explanation: "进程可以在自己的 PID namespace 中是首个进程，在祖先 PID namespace 中则有另一个编号。挂载隔离决定能看到哪些挂载点，CPU 配额决定能使用多少处理器时间，都不负责分配 PID。",
      },
      {
        id: "isolation-worker-budget",
        prompt: "一个容器里的转换服务会动态派生多个工作进程。希望所有进程在每个 100 毫秒的配额周期内合计最多使用 50 毫秒 CPU 时间，不能因增加进程数而增加总预算。该怎么设置？",
        options: [
          "将服务及其子进程放进同一个 CPU cgroup，在组上设置周期和配额",
          "为每个工作进程各建一个 CPU cgroup，分别给足 50 毫秒配额",
          "将所有工作进程放进同一个 PID namespace，统一进程编号范围",
        ],
        answer: 0,
        explanation: "组内进程共同消耗这 50 毫秒的 CPU 时间，多个核心同时工作时可能更早用完。逐个分配会使总预算随进程数增长，隔离进程号则不限制 CPU 时间。",
      },
    ],
    assessment: {
      id: "isolation-kernel-lab",
      prompt: "兼容性实验室只有一台 Linux 主机，要同时启动两个测试环境，各自引导不同版本的 Linux 内核，且不能替换宿主机内核。哪种方案满足要求？",
      options: [
        "启动两个普通容器，各用不同发行版的根文件系统",
        "启动两个普通容器，分别隔离挂载和进程视图并限制内存",
        "启动两台完整虚拟机，为每台虚拟机配置所需的来宾内核",
      ],
      answer: 2,
      explanation: "普通 Linux 容器共享宿主机内核。更换根文件系统能换掉用户态工具和库，namespace 与 cgroup 能隔离视图和限制资源，但都不会引导另一套内核。虚拟机可以独立引导来宾内核。",
    },
  },
  {
    id: "container-egress",
    day: 32,
    title: "容器出网的最小权限与阶段隔离",
    questions: [
      {
        id: "egress-offline-render",
        prompt: "渲染任务只在安装字体时需要访问指定字体仓库，运行时从挂载目录读取素材并写回图片。哪种出网策略既能完成任务，又符合最小权限原则？",
        options: [
          "安装期和运行期都只允许访问字体仓库",
          "安装期允许访问所有素材仓库，运行期禁止出网",
          "安装期只允许访问指定字体仓库，运行期禁止出网",
        ],
        answer: 2,
        explanation: "字体在安装期就已备齐，运行期没有网络依赖。两个阶段都应默认拒绝出网，只在安装期为指定仓库放行。保留运行期访问或扩大安装期范围都会多授权。",
      },
      {
        id: "egress-report-destination",
        prompt: "报表服务安装时只需从内部包仓库下载依赖，运行时只需向归档服务的指定端口提交报表。安装期已经单独配置。运行期默认拒绝出网，应该添加哪条例外？",
        options: [
          "只允许访问归档服务的指定端口",
          "允许访问所有内部服务的同一端口",
          "允许访问归档服务的指定端口，同时保留内部包仓库的安装权限",
        ],
        answer: 0,
        explanation: "运行期的必要条件同时限定了目标服务和端口。只限制端口会多放行其他服务，沿用安装权限则会多放行包仓库。内部地址也要按实际用途授权。",
      },
    ],
    assessment: {
      id: "egress-model-refresh",
      prompt: "离线识别平台每周更新一次词库。独立的词库安装任务负责下载并发布只读快照，常驻识别容器只读快照。新版词库改由新仓库独家提供，旧仓库已停用。上线后应如何调整出网授权？",
      options: [
        "给安装任务和识别容器都换成新仓库权限，识别容器只在更新日获准出网",
        "仅在安装任务执行时放行新仓库，撤销旧仓库授权，识别容器继续禁止出网",
        "安装任务同时保留新旧仓库权限，识别容器继续禁止出网",
      ],
      answer: 1,
      explanation: "更新日需要联网的仍然只有安装任务。识别容器通过只读快照取得新词库，无需临时出网。旧仓库已不再提供词库，应在迁移时一并移除这项授权。",
    },
  },
  {
    id: "distributed-rate",
    day: 33,
    title: "限流算法与分布式配额",
    questions: [
      {
        id: "rate-minute-boundary",
        prompt: "接口按自然分钟划分固定窗口，每分钟最多放行 10 次。某客户端在 12:00:59 和 12:01:01 各发来 10 次请求，此前没有请求。另一种方案用滑动窗口精确统计最近 60 秒内已放行的次数，上限也是 10。两种方案对第二批请求分别能放行几次？",
        options: [
          "固定窗口 0 次，滑动窗口 10 次",
          "固定窗口 10 次，滑动窗口 0 次",
          "固定窗口 10 次，滑动窗口 10 次",
        ],
        answer: 1,
        explanation: "固定窗口在 12:01:00 重置，所以第二批有 10 个名额。滑动窗口向前看 60 秒，两秒前放行的 10 次仍在范围内，第二批没有剩余名额。",
      },
      {
        id: "rate-idle-burst",
        prompt: "预览服务空闲后要能立即放行最多 6 个突发请求，长期平均放行速率不超过每秒 2 个。没有额度就拒绝，不排队。哪种方案满足要求？",
        options: [
          "使用匀速出队的漏桶，每 500 毫秒放行 1 个，队列容量为 6",
          "使用固定窗口，每个自然秒最多放行 2 个，不保留剩余额度",
          "使用容量为 6 的令牌桶，每秒补充 2 枚，每次放行消耗 1 枚",
        ],
        answer: 2,
        explanation: "令牌桶空闲时最多积攒 6 枚令牌，可以一次用完，之后靠每秒补充的 2 枚维持长期速率。匀速漏桶会让请求排队，固定秒窗口则不能把空闲时的额度留给突发请求。",
      },
    ],
    assessment: {
      id: "rate-last-ticket",
      prompt: "三个网关实例共用每租户每分钟 100 次的限额。某租户本分钟已用 99 次，两个实例同时收到该租户的请求，处理期间不会跨分钟。共享存储可用，怎样保证恰好再放行 1 次？",
      options: [
        "以租户和分钟为共享键，原子地判断是否还有额度并在有额度时加一，只放行成功占用名额的请求",
        "两个实例先各自读取共享计数，读到小于 100 就分别执行原子加一并放行",
        "每个实例按本地缓存的 99 判断是否放行，处理完再把本地增量汇总到共享存储",
      ],
      answer: 0,
      explanation: "判断和占用最后一个名额必须是同一次原子操作。第一个请求把计数从 99 改成 100 后，第二个就不能再占用。若只保证加一是原子的，两个实例仍可能都先读到 99 并同时放行。",
    },
  },
];
