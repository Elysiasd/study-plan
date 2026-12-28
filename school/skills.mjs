// 每组按首测、变式排列；answer 是正确选项的零基下标。
import { assessments } from './assessments.mjs';
import { nextSkills } from './skills-next.mjs';

const initialSkills = [
  {
    id: "go-channel",
    day: 21,
    title: "Go channel 的关闭与接收",
    questions: [
      {
        id: "channel-samples",
        prompt: "Go 采集器向容量为 2 的整数通道依次写入 7 和 0，随后关闭通道。唯一的消费者这时才开始接收。连续三次接收得到的 (值, ok) 依次是什么？",
        options: [
          "(7, true)、(0, false)、(0, false)",
          "(7, true)、(0, true)、(0, false)",
          "(7, false)、(0, false)、(0, false)",
        ],
        answer: 1,
        explanation: "关闭不会丢弃缓冲里的样本。前两次都取到了实际发送的值，所以即使第二个值是 0，ok 也为 true。第三次通道已关闭且已排空，才得到 (0, false)。",
      },
      {
        id: "channel-merge",
        prompt: "Go 日志合并器在循环中用 select 从 a、b 两个通道接收，没有 default。a 已关闭并排空，b 仍在运行但暂时没有数据。收到 a 的 ok=false 后，怎样让下一轮安静地等待 b？",
        options: [
          "保留 a，读到 ok=false 就用 continue 跳到下一轮",
          "保留 a，每轮把接收 b 的分支放在接收 a 之前",
          "把合并器本地的通道变量 a 设为 nil，再进入下一轮",
        ],
        answer: 2,
        explanation: "已关闭且排空的通道每次都能立即返回零值和 false，继续轮询会空转，调换分支顺序也不会让它失去就绪状态。nil 通道的接收分支无法就绪，循环就能等到 b 有消息。",
      },
    ],
  },
  {
    id: "go-gc",
    day: 22,
    title: "Go GC 与对象可达性",
    questions: [
      {
        id: "gc-move-reference",
        prompt: "用三色模型推演 Go GC：索引 A 已标黑，队列 B 已标灰但尚未扫描，白色对象 X 只被 B 引用。程序先让 A 指向 X，再删掉 B 对 X 的引用。假设没有写屏障，也不重扫黑色对象，可能发生什么？",
        options: [
          "扫描 B 时已看不到 X，仍能从 A 到达的 X 可能漏标",
          "B 变灰时已标记其全部子对象，X 会留在待扫描队列里",
          "A 写入新引用后会从黑色退回灰色，X 将在扫描 A 时被发现",
        ],
        answer: 0,
        explanation: "灰色只说明发现了 B，不代表已沿它的引用找到 X。扫描器错过 B 的旧引用，又不会回头看 A 的新引用。Go 的混合写屏障正是为了在引用变化时避免漏掉这类存活对象。",
      },
      {
        id: "gc-expired-cache",
        prompt: "Go 服务用全局 map 存放报表。过期后查询会跳过该条目，但 map 仍保留指向报表的指针，其他地方已不再引用它。怎样才能让这些报表在后续 GC 中具备被回收的条件？",
        options: [
          "把 GOGC 从 100 调到 50，让标记更频繁地遍历缓存",
          "从 map 删除过期条目，断开全局变量到报表的引用路径",
          "等所有查询结束后调用 runtime.GC()，在空闲时完成整轮标记",
        ],
        answer: 1,
        explanation: "业务上的过期不等于 GC 眼中的不可达。只要全局 map 还指向报表，每轮标记都能找到它。降低 GOGC 或主动触发回收只改变回收时机，不能替程序删除引用。",
      },
    ],
  },
  {
    id: "go-context",
    day: 23,
    title: "Go context 取消与泄漏排查",
    questions: [
      {
        id: "context-siblings",
        prompt: "Go 网关的请求 context 还剩 400 毫秒到期。此刻用它分别派生查价和查库存两个子 context，各设 1 秒超时。100 毫秒后只调用查价的 cancel。若没有其他取消操作，查库存的 context 此时还剩多少时间？",
        options: [
          "已取消，因为两个分支共用同一个父 context",
          "约 900 毫秒，因为查库存分支有独立的 1 秒超时",
          "约 300 毫秒，因为它仍受父请求原有截止时间约束",
        ],
        answer: 2,
        explanation: "取消查价分支不会向上传到父请求，也不会横向取消查库存分支。但子 context 不能延长父级期限，所以查库存实际只获得了 400 毫秒预算，已用去 100 毫秒。",
      },
      {
        id: "context-stuck-reader",
        prompt: "Go 订阅服务在客户端断开时会取消订阅的 context。流量回落后，pprof 显示越来越多的 goroutine 停在从共享通道 events 接收的那一行。通道可能长期无消息，也不能由订阅者关闭。怎样让空闲订阅者在取消后退出？",
        options: [
          "用 select 同时等待 events 和 ctx.Done()，收到取消信号就返回",
          "每次接收前检查 ctx.Err()，若尚未取消就直接阻塞接收 events",
          "为每次接收派生带超时的子 context，在直接接收 events 后检查是否超时",
        ],
        answer: 0,
        explanation: "取消只会发出信号，不能打断普通的通道接收。若检查后才取消，下一次检查就可能永远执行不到。把 Done 和接收放进同一个 select，没消息时也有退出路径。",
      },
    ],
  },
  {
    id: "python-gil",
    day: 24,
    title: "Python GIL 与线程并行",
    questions: [
      {
        id: "gil-socket-wait",
        prompt: "在启用 GIL 的同一个 CPython 解释器里，线程甲用标准库 socket 等待网络数据，线程乙用纯 Python 循环整理记录。监控显示甲等待期间乙一直有进展。哪种解释符合这个现象？",
        options: [
          "甲阻塞在网络读取时通常会释放 GIL，乙可以拿到锁执行字节码",
          "甲等待时仍持有 GIL，到解释器的线程切换间隔后，乙就能强制接管锁",
          "甲只让出了 CPU，没有释放 GIL；乙的循环只读数据，因此执行时不需要这把锁",
        ],
        answer: 0,
        explanation: "这里的锁由同一解释器的线程竞争，不按对象或 CPU 核划分。甲等待网络时不需要一直持锁，乙可以利用这段时间计算；这不代表两个线程在同时执行 Python 字节码。",
      },
      {
        id: "gil-image-filter",
        prompt: "在同一个启用 GIL 的 CPython 解释器里，两个线程分别处理独立图片。每张图先用纯 Python 循环整理像素，再调用明确会在计算期间释放 GIL 的原生滤镜。机器有多个空闲核心。以下对并行能力的描述哪项正确？",
        options: [
          "两个循环和两个滤镜都能并行，因为图片独立，线程之间没有共享写入",
          "两个循环和两个滤镜都只能轮流计算，因为它们属于同一个解释器",
          "两个原生滤镜可以并行，两个纯 Python 循环仍需轮流执行字节码",
        ],
        answer: 2,
        explanation: "判断依据是计算时是否需要持有 GIL，而不是工作是否耗 CPU。原生滤镜放开锁后可以同时在不同核心计算；两段纯 Python 循环即使处理不同图片，也要竞争同一把锁。",
      },
    ],
  },
  {
    id: "asyncio-tasks",
    day: 25,
    title: "asyncio 的 Task 调度与 await",
    questions: [
      {
        id: "asyncio-fetch-pair",
        prompt: "Python 的 fetch 是 async def 函数，进入函数体才发出请求，随后异步等待响应。两个请求互不依赖。以下哪种写法能让两次网络等待重叠？",
        options: [
          "先执行 a = fetch(1); b = fetch(2)，再执行 await a; await b",
          "先执行 a = asyncio.create_task(fetch(1)); b = asyncio.create_task(fetch(2))，再执行 await a; await b",
          "先执行 await asyncio.create_task(fetch(1))，返回后再执行 await asyncio.create_task(fetch(2))",
        ],
        answer: 1,
        explanation: "先调度两个 Task，当前任务等待 a 时，事件循环也能推进 b。单独调用 fetch 只创建协程对象，不会发出请求；创建一个 Task 就立刻等它结束，也会推迟第二次请求。",
      },
      {
        id: "asyncio-ready-cache",
        prompt: "在单线程 asyncio 事件循环中，任务甲正执行 append('读'); await cached; append('写')。cached 是已成功完成的 asyncio.Future，append 只是普通列表追加。任务乙已就绪，准备追加 '刷新'。为什么乙没能插在 '读' 和 '写' 之间？",
        options: [
          "已完成的 Future 可以直接返回结果，甲在这里没有挂起",
          "甲在 await 处挂起了，但事件循环会优先恢复最近挂起的任务",
          "乙只有被甲显式 await 后才能运行，即使它已经是就绪的 Task",
        ],
        answer: 0,
        explanation: "await 是可能挂起的位置，不是强制切换指令。这个 Future 已有结果，甲能直接执行第二次追加。若等待的是尚未完成的 Future，甲才会在此交还控制权，乙无需被甲显式等待就有机会运行。",
      },
    ],
  },
  {
    id: "asyncio-blocking",
    day: 26,
    title: "asyncio 阻塞调用与 to_thread",
    questions: [
      {
        id: "blocking-label-print",
        prompt: "Python 3.11 的 asyncio 服务要调用同步函数 print_label(order)。它会阻塞等待打印机响应并返回一个字符串。为了让同一事件循环继续发送心跳，同时等到打印结果，应该怎么写？",
        options: [
          "await asyncio.to_thread(print_label(order))",
          "先执行 await asyncio.sleep(0)，再执行 result = print_label(order)",
          "result = await asyncio.to_thread(print_label, order)",
        ],
        answer: 2,
        explanation: "把函数本身和参数分开传，线程池才能代为执行。写成 print_label(order) 会在传参前就阻塞事件循环，随后传入的还是字符串。sleep(0) 只能先让出一次，不能改变后面同步调用的执行线程。",
      },
      {
        id: "blocking-upload-timeout",
        prompt: "Python 服务用 await asyncio.wait_for(asyncio.to_thread(upload, file), timeout=1) 上传文件。超时时，线程已进入同步上传函数，该函数不检查取消信号。收到 TimeoutError 后，能否认定文件没有上传成功？",
        options: [
          "能，wait_for 已取消等待的任务，工作线程也会在超时时中止上传",
          "不能，工作线程仍可能完成上传，重试前应核对远端状态或使用幂等键",
          "不能，但只要改用单线程池，重试就会自动复用首次上传的结果",
        ],
        answer: 1,
        explanation: "超时结束的是协程对结果的等待，不能强制停止已运行的线程。远端可能已经保存文件，即使调用方没拿到返回值。单线程池只能让两次调用排队，不能去重。同步客户端也应设置自身的超时。",
      },
    ],
  },
];

export const skills = [
  ...initialSkills.map(skill => ({ ...skill, assessment: assessments[skill.id] })),
  ...nextSkills,
];
