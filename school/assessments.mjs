export const assessments = {
  "go-channel": {
    id: "channel-shard-shutdown",
    prompt: "Go 的两个分片扫描器各向同一个无缓冲通道 out 发送一条结果，发送完成后才调用 wg.Done()。wg 已计入这两个扫描器。主协程是唯一接收者，要用 for range out 收齐结果并自然结束。哪种安排能保证这一点？",
    options: [
      "主协程先执行 wg.Wait()，再关闭 out，最后开始遍历",
      "每个扫描器发完自己的结果就关闭 out，主协程立即开始遍历",
      "另起一个协程执行 wg.Wait() 后关闭 out，主协程立即开始遍历",
    ],
    answer: 2,
    explanation: "无缓冲发送要等接收者。主协程若先等扫描器结束，双方就会互等。让主协程负责接收，另一个协程等两次发送都完成后统一关闭，遍历就能结束。扫描器各自关闭会导致向已关闭的通道发送或重复关闭。",
  },
  "go-gc": {
    id: "gc-editor-history-cycle",
    prompt: "Go 编辑器关闭文档后，堆上的两个历史节点甲、乙仍互相指向，乙还指向字体表。全局变量只保留字体表，字体表不指回历史节点。程序中没有其他引用，也没有终结器。下一轮 GC 从根开始标记时，哪些对象可达？",
    options: [
      "只有字体表",
      "字体表和乙，但不包括甲",
      "字体表、甲和乙",
    ],
    answer: 0,
    explanation: "从全局变量出发只能走到字体表。乙指向字体表，不能反过来让标记器从字体表走到乙。甲、乙之间的环没有来自根的入口，两者都可以被回收。",
  },
  "go-context": {
    id: "context-batch-cleanup",
    prompt: "Go 常驻进程在 run 函数的无限循环中逐批处理数据。每轮用 context.WithCancel(context.Background()) 创建 ctx 和 cancel，执行 defer cancel()，再启动一个只等 <-ctx.Done() 就退出的监控协程。同步处理本批数据后直接进入下一轮。怎样让每个监控协程在本批处理期间保持运行，批次结束时就收到退出信号？",
    options: [
      "把 defer cancel() 移到循环体最后一行，仍由 run 注册",
      "把单批逻辑移入每轮调用一次的函数，在该函数内创建 ctx 并执行 defer cancel()",
      "把 defer cancel() 移到监控协程中，在等待 ctx.Done() 前注册",
    ],
    answer: 1,
    explanation: "defer 在所属函数返回时执行，不在循环的一轮结束时执行。单批函数返回时会取消本批的 context。若由 run 注册，取消会一直推迟；若由监控协程注册，它又要先收到取消信号才能返回。",
  },
  "python-gil": {
    id: "gil-simulation-workers",
    prompt: "启用 GIL 的 CPython 服务要同时跑四组独立模拟。每组都长时间执行纯 Python 运算，输入输出可序列化，机器有四个空闲核心。不能改写计算逻辑，哪种方案能让四组模拟有机会在四个核心上同时执行 Python 字节码？",
    options: [
      "在同一解释器中启动四个线程，分别绑定到不同核心",
      "在同一解释器中启动四个线程，缩短线程切换间隔",
      "用进程池启动四个工作进程，分别执行一组模拟",
    ],
    answer: 2,
    explanation: "各工作进程有独立的解释器和 GIL，因此能分别占用不同核心执行字节码。绑定核心只限制线程在哪里运行，缩短切换间隔只改变轮换频率，两者都不会增加同一解释器中可同时持锁的线程数。",
  },
  "asyncio-tasks": {
    id: "asyncio-shared-ticket",
    prompt: "Python 售票服务在同一个 asyncio 事件循环中执行 ticket = asyncio.create_task(issue())。issue 每运行一次就签发一张新票并返回票号。两个核验任务拿到的是同一个 ticket，甲在签发完成前执行 await ticket，乙在甲拿到票号后才执行 await ticket。没有异常或取消，最终会怎样？",
    options: [
      "只签发一张票，甲和乙拿到相同的票号",
      "签发两张票，乙的 await 会重新执行 issue",
      "只签发一张票，乙会因重复等待而收到 RuntimeError",
    ],
    answer: 0,
    explanation: "一个 Task 代表一次执行，并保存这次执行的结果。甲等待签发完成，乙读取同一个 Task 保存的票号。不能重复等待的是已经执行完的原始协程对象，不是包装它的 Task。",
  },
  "asyncio-blocking": {
    id: "blocking-lazy-archive",
    prompt: "Python 3.11 的同步生成器函数 records(path) 在每次迭代时阻塞读取磁盘并 yield 一条记录。文件很小，可以一次装入内存。asyncio 服务需要得到完整列表，哪种写法能让所有磁盘读取都在线程池中完成，而不阻塞事件循环？",
    options: [
      "it = await asyncio.to_thread(records, path)，然后在协程中执行 rows = list(it)",
      "在协程中执行 rows = await asyncio.to_thread(lambda: list(records(path)))",
      "在协程中用 for row in records(path) 收集记录，每轮末尾执行 await asyncio.sleep(0)",
    ],
    answer: 1,
    explanation: "调用生成器函数只创建迭代器，真正读盘的是逐条取值的过程。把 list 构造放进工作线程，迭代也就在那里完成。只在线程中创建迭代器，或在两条记录之间让出控制权，都会让事件循环线程承担每次阻塞读取。",
  },
};
