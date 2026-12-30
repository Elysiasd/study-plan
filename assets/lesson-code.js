/* Core code + key techniques for each bagu lesson, keyed by sequence day (1-26, same keys as LEARN.days).
   Shape: { tech: [[name, one-line role], ...], code: [{ t, lang, src, note }] }
   Keep snippets short (about 6-12 lines) and self-contained so they can be read in under a minute. */
window.LEARN_CODE = {
  1: {
    tech: [
      ["三次握手", "SYN → SYN+ACK → ACK，双向同步初始序号 ISN"],
      ["四次挥手与半关闭", "两个方向各自关闭，ACK 和 FIN 可以分开发"],
      ["TIME_WAIT / 2MSL", "最后一个 ACK 丢了能重发，旧报文过期不干扰新连接"],
      ["CLOSE_WAIT 排查", "大量 CLOSE_WAIT = 应用收到 FIN 后没调用 close()"],
      ["长连接 / tcp_tw_reuse", "短连接高并发时避免 TIME_WAIT 占满本地端口"]
    ],
    code: [
      {
        t: "服务端状态机：握手 3 步，挥手 4 步",
        lang: "pseudo",
        src: `// —— 建立连接 ——
LISTEN   + SYN            -> 回 SYN+ACK(seq=y, ack=x+1)，变 SYN_RCVD
SYN_RCVD + ACK(ack=y+1)   -> 变 ESTABLISHED        // 三次握手完成

// —— 关闭连接（服务端是被动关闭方）——
ESTABLISHED + FIN         -> 回 ACK，变 CLOSE_WAIT  // 我还能继续发数据
CLOSE_WAIT  + close()     -> 发 FIN，变 LAST_ACK    // 发完了，我也关
LAST_ACK    + ACK         -> 变 CLOSED`,
        note: "只有<b>主动关闭方</b>会进 TIME_WAIT：它要等 2MSL，一是怕最后一个 ACK 丢了对方重传 FIN，二是让旧连接的报文过期。SYN 占一个序号，所以确认号是 x+1。"
      }
    ]
  },
  2: {
    tech: [
      ["序号与累计确认", "按字节编号，ack 表示「这个号之前的全部收到」"],
      ["超时重传 RTO", "按 RTT 采样估算重传时间，超时后指数退避"],
      ["快速重传 + SACK", "3 个重复 ACK 立刻重传；SACK 只补缺口那一块"],
      ["滑动窗口 / rwnd", "接收方通告还能收多少，做流量控制"],
      ["拥塞控制 cwnd", "慢启动、拥塞避免、快重传快恢复"]
    ],
    code: [
      {
        t: "发送方：只盯 ACK 和超时两个事件（伪代码）",
        lang: "pseudo",
        src: `// 窗口 [base, next)：base 是最早未确认的字节
on ACK(ack, rwnd):
    if ack == base and next > base: dup += 1   // 重复 ACK
    else: base = ack, dup = 0                  // 累计确认，窗口前移
    if dup == 3: retransmit(base)              // 快速重传，不等超时

on timeout:
    ssthresh = cwnd / 2
    cwnd = 1                                   // 超时：回到慢启动
    retransmit(base)

发送窗口 = min(cwnd, rwnd)                      // 能发多少 = 两者取小`,
        note: "慢启动并不慢：cwnd 每个 RTT 翻倍。<b>快恢复</b>（3 个重复 ACK）只把 cwnd 降到 ssthresh，<b>超时</b>才会降到 1。"
      }
    ]
  },
  3: {
    tech: [
      ["持久连接 keep-alive", "1.1 复用 TCP，但同一连接上的响应必须排队"],
      ["二进制分帧 + Stream ID", "HTTP/2 在一个连接里交错传输多个请求"],
      ["HPACK 头部压缩", "用静态表 / 动态表压缩重复的请求头"],
      ["QUIC（跑在 UDP 上）", "自带可靠传输、拥塞控制和 TLS 1.3，按流重传"],
      ["0-RTT 与连接 ID", "恢复连接第一个包就带数据；手机切网络不断线"]
    ],
    code: [
      {
        t: "HTTP/2 的一帧长什么样",
        lang: "js",
        src: `// HTTP/2 帧头固定 9 字节：长度(3) + 类型(1) + 标志(1) + Stream ID(4)
const frame = {
  length: 3,                      // 载荷长度，24 位
  type: "HEADERS" | "DATA" | "RST_STREAM" | "SETTINGS",
  flags: 0,
  streamId: 1,                    // 同一个请求的所有帧共用这个 ID
  payload: "..."
};

// 一个 TCP 连接里，不同 Stream 的帧可以交错发送：
send(1, "HEADERS", ":path /a");  send(3, "HEADERS", ":path /b");
send(1, "DATA", "A1");           send(3, "DATA", "B1");
send(1, "DATA", "A2");`,
        note: "HTTP/2 解决的只是<b>应用层</b>队头阻塞：所有流仍共用一个 TCP，丢一个包全部流都要等重传。HTTP/3 的 QUIC 让每个流独立重传。"
      }
    ]
  },
  4: {
    tech: [
      ["对称加密", "AES / ChaCha20，快；难点是密钥怎么安全交给对方"],
      ["非对称加密", "RSA / ECC，只用来认证身份和协商密钥"],
      ["ECDHE 密钥交换", "临时密钥对，提供前向保密"],
      ["证书链校验", "网站证书 → 中间 CA → 根 CA，逐级用上一级公钥验签"],
      ["TLS 1.3 的 1-RTT", "ClientHello 直接带 key_share；证书等握手消息也加密"]
    ],
    code: [
      {
        t: "TLS 1.3 握手：1 个 RTT 搞定",
        lang: "pseudo",
        src: `Client -> Server:  ClientHello + key_share   // 客户端 ECDHE 公钥
Server -> Client:  ServerHello + key_share   // 服务端 ECDHE 公钥
                   ┌ {Certificate}            // 证书链：证明「我是这个域名」
                   │ {CertificateVerify}      // 用证书私钥签名，证明我有私钥
                   └ {Finished}               // 校验前面所有握手消息
                   // 以上三个用会话密钥加密；会话密钥 = ECDHE(私钥, 对方公钥)
Client -> Server:  {Finished}
之后：双方用同一个会话密钥做对称加密传数据`,
        note: "证书里只有<b>公钥</b>，私钥永远不出服务器。<b>签名</b> = 用私钥对内容哈希运算，验签用公钥。会话恢复的 0-RTT 数据能被重放，只适合幂等请求。"
      }
    ]
  },
  5: {
    tech: [
      ["SSE 协议", "Content-Type: text/event-stream，一行 data: 一条消息，空行分隔"],
      ["EventSource", "浏览器自动重连，并带上 Last-Event-ID 续传"],
      ["关闭代理缓冲", "Nginx proxy_buffering off 或上游回 X-Accel-Buffering: no"],
      ["逐块 Flush", "每收到一块立刻推给客户端；流式接口别开整包 gzip"],
      ["背压与断开取消", "客户端写不动就暂停读上游；客户端断开立刻取消上游请求"]
    ],
    code: [
      {
        t: "Go：一个最小的 SSE 流式转发",
        lang: "go",
        src: `func stream(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Content-Type", "text/event-stream")
    w.Header().Set("X-Accel-Buffering", "no")     // 让 Nginx 不攒数据
    flusher, ok := w.(http.Flusher)
    if !ok { return }
    for {
        select {
        case <-r.Context().Done():                // 客户端断开
            return                                // 取消上游请求，别再烧 token
        case chunk := <-upstream:
            fmt.Fprintf(w, "data: %s\\n\\n", chunk) // 空行 = 一条消息结束
            flusher.Flush()                       // 立刻推给浏览器
        }
    }
}`,
        note: "反斜杠 n 两连是换行：<b>两条</b>换行才是消息结束。没数据时定时写一行注释 <b>: ping</b> 保活，避免代理读超时断开。"
      }
    ]
  },
  7: {
    tech: [
      ["地址空间隔离", "进程有独立页表，一个崩了不影响别的"],
      ["上下文切换", "换页表 + TLB / 缓存失效：进程切换比线程切换贵"],
      ["用户态协程", "切换不进内核、不换页表；goroutine 初始栈只有 2KB"],
      ["线程 = CPU 调度单位", "共享堆和文件描述符，各自有栈和寄存器"]
    ],
    code: [
      {
        t: "一次切换，内核和协程各自做了什么",
        lang: "pseudo",
        src: `// 线程切换（内核完成）
switch_to(prev, next):
    save prev.regs                    // 寄存器、PC、栈指针
    if prev.mm != next.mm:            // 不同进程才需要换页表
        load_cr3(next.mm.page_table)  // 开销大头：TLB 失效、缓存变冷
    load next.regs
    return_to_user(next)

// 协程切换（用户态完成，如 goroutine 的 gogo）
gogo(next):
    save PC/SP into current.g
    restore PC/SP from next.g         // 不陷入内核、不换页表 → 快一个数量级`,
        note: "进程切换贵在<b>换页表导致 TLB 失效</b>；线程切换不用换页表；协程切换完全是用户态的函数调用级开销。"
      }
    ]
  },
  8: {
    tech: [
      ["竞态条件", "count++ 是读-改-写三步，并发会丢失更新"],
      ["互斥锁 / 自旋锁", "互斥锁拿不到就休眠；自旋锁原地空转，适合多核下极短临界区"],
      ["原子操作 CAS", "简单计数不必加锁"],
      ["信号量 P / V", "一个计数器，控制「还有几个名额」"],
      ["条件变量", "配合互斥锁，用 while 检查条件防虚假唤醒"],
      ["死锁四条件", "互斥、持有并等待、不可抢占、循环等待；固定顺序加锁最常用"]
    ],
    code: [
      {
        t: "Go：互斥锁保护临界区",
        lang: "go",
        src: `var (
    mu    sync.Mutex
    count int
)

func add() {
    mu.Lock()
    defer mu.Unlock()      // 任何返回路径都会解锁
    count++                // 读-改-写：同一时刻只有一个线程能进来
}

var n int64
func addAtomic() { atomic.AddInt64(&n, 1) }  // 只是计数：CAS 原子操作，不用锁`,
        note: "锁保护的叫<b>临界区</b>，范围越小越好。锁里不要做网络请求或长时间计算。"
      },
      {
        t: "条件变量：等一个条件成立",
        lang: "go",
        src: `mu.Lock()
for len(queue) == 0 {      // 必须用 for 循环检查，不能写 if
    notEmpty.Wait()        // Wait 会释放锁并睡眠；被唤醒时重新加锁，再检查一次
}
item := queue[0]
queue = queue[1:]
mu.Unlock()`,
        note: "被唤醒不代表条件一定成立（<b>虚假唤醒</b> / 被别人抢先），所以醒来后要再检查一遍。"
      }
    ]
  },
  9: {
    tech: [
      ["虚拟内存与分页", "虚拟地址 = 页号 + 页内偏移，页表映射到物理页框"],
      ["四级页表 + TLB", "x86-64 逐级查 4 张表；TLB 缓存最近用过的页表项"],
      ["缺页中断", "major fault 要读磁盘，minor fault 只需分配页框"],
      ["页面置换", "LRU 换最久没用的；Clock 用访问位给第二次机会"],
      ["按需调页 / 写时复制", "malloc 不立刻给物理页；fork 后父子先共享只读页"]
    ],
    code: [
      {
        t: "x86-64 四级页表：一次地址翻译",
        lang: "pseudo",
        src: `VA = [ 47..39 | 38..30 | 29..21 | 20..12 | 11..0 ]
      PGD       PUD       PMD       PTE      offset

table = CR3                       // 根页表（PGD）的物理地址
for index in [PGD, PUD, PMD, PTE]:
    entry = table[index]          // 查当前这一级页表
    if entry.P == 0:              // Present = 0：这一页不在内存
        raise PageFault(VA)       // 交给内核：调页进来，或发 SIGSEGV
    table = entry.frame << 12     // 取出下一级页表的物理地址
PA = table | (VA & 0xFFF)         // 物理页框号 + 页内偏移`,
        note: "每级页表本身就是一页；进程只常驻用到的那些。TLB 命中时整段查表都跳过。"
      },
      {
        t: "Clock 置换：给「最近用过」的页第二次机会",
        lang: "pseudo",
        src: `while true:
    p = frames[hand]              // 指针像钟表一样转圈
    if p.accessed == 0:           // 这一圈都没被访问过 → 换出
        evict(p)
        break
    p.accessed = 0                // 访问位清零，留着下一圈再考察
    hand = (hand + 1) % N`,
        note: "硬件在每次访问时把访问位置 1。Clock 不用维护完整的使用时间顺序，却接近 LRU 的效果。"
      }
    ]
  },
  10: {
    tech: [
      ["select / poll", "每次把全部 fd 传入内核逐个检查，O(n)；select 上限 1024"],
      ["epoll", "epoll_ctl 注册进红黑树，epoll_wait 只返回就绪链表，O(就绪数)"],
      ["LT 与 ET", "LT 有数据就一直通知；ET 只在状态变化时通知一次"],
      ["非阻塞 IO", "ET 必须配合非阻塞 fd，循环读到 EAGAIN"],
      ["Reactor 模型", "事件循环 + 分发；主从 Reactor 是 Nginx / Netty 的思路"]
    ],
    code: [
      {
        t: "C：epoll 的四个调用",
        lang: "c",
        src: `int ep = epoll_create1(0);                 // 创建：红黑树 + 就绪链表
struct epoll_event ev = { .events = EPOLLIN, .data.fd = fd };
epoll_ctl(ep, EPOLL_CTL_ADD, fd, &ev);     // 注册一次，之后不用重复传 fd

struct epoll_event evs[64];
for (;;) {
    int n = epoll_wait(ep, evs, 64, -1);   // 只返回就绪的 fd（可能 0 个）
    for (int i = 0; i < n; i++)
        handle(evs[i].data.fd);            // 读、写或 accept
}`,
        note: "epoll_wait 的复杂度只和<b>就绪的 fd 数</b>有关，和总连接数无关；这是它能扛几十万连接的原因。"
      },
      {
        t: "ET（边缘触发）必须读到 EAGAIN",
        lang: "c",
        src: `set_nonblocking(fd);                      // ET 搭配非阻塞 fd
for (;;) {
    ssize_t n = read(fd, buf, sizeof buf);
    if (n > 0) handle(buf, n);             // 有数据就继续读
    else if (n == -1 && errno == EAGAIN) break;  // 读空了：等下次事件
    else { close(fd); break; }             // 对端关闭或出错
}`,
        note: "ET 下如果只读了一次就等下一次通知，缓冲里剩下的数据可能永远没人读。LT 则每次 epoll_wait 都会再提醒，写起来简单些。"
      }
    ]
  },
  11: {
    tech: [
      ["B+ 树", "节点 = 一页 16KB，矮胖（3–4 层），叶子用双向链表相连"],
      ["聚簇索引", "主键索引的叶子存整行数据"],
      ["二级索引与回表", "叶子存「索引列 + 主键」，查其它列要回主键索引再查一次"],
      ["覆盖索引", "要的列都在索引里，不用回表，EXPLAIN 显示 Using index"],
      ["最左前缀", "(a,b,c) 必须带上 a；a 同值后按 b、c 排，遇到范围后面的列不再定位"],
      ["索引失效", "对列用函数或运算、隐式类型转换、LIKE '%…'、OR 里有没索引的列"]
    ],
    code: [
      {
        t: "回表、覆盖索引与最左前缀",
        lang: "sql",
        src: `-- 二级索引：叶子存 name + 主键 id
CREATE INDEX idx_name ON users (name);

-- 覆盖索引：要查的列都在索引里，Extra 显示 Using index
SELECT id, name FROM users WHERE name = '张三';
-- 要其它列：拿主键 id 回主键索引再查一次（回表）
SELECT * FROM users WHERE name = '张三';

-- 联合索引 (a, b, c)：先按 a 排，再按 b、c
CREATE INDEX idx_abc ON t (a, b, c);
SELECT * FROM t WHERE a = 1 AND b = 2;      -- 用到 a、b
SELECT * FROM t WHERE b = 2;                -- 没带最左列 → 用不上
SELECT * FROM t WHERE a = 1 AND b > 2;      -- b 是范围，c 不再定位`,
        note: "判断能不能用上索引看 EXPLAIN 的 <b>type / key / Extra</b>：type=ALL 是全表扫描，Extra 有 Using index 是覆盖索引。"
      }
    ]
  },
  12: {
    tech: [
      ["undo log", "记修改前的旧值，回滚时还原 → 原子性"],
      ["redo log / WAL", "先写日志再刷数据页，崩溃后重放 → 持久性"],
      ["锁 + MVCC", "实现隔离性的两套手段"],
      ["四种隔离级别", "读未提交 < 读已提交 < 可重复读 < 串行化，依次解决脏读、不可重复读、幻读"],
      ["间隙锁 / 临键锁", "RR 下当前读锁住一个范围，挡住幻读"]
    ],
    code: [
      {
        t: "一个事务在数据库里留下了什么",
        lang: "sql",
        src: `BEGIN;
-- 改之前把旧值写进 undo log（回滚用）；改之后的新值写进 redo log（崩溃恢复用）
UPDATE account SET balance = balance - 100 WHERE id = 1;
UPDATE account SET balance = balance + 100 WHERE id = 2;
-- 此时别的会话来读 id=1：读到旧值还是新值，取决于它的隔离级别
COMMIT;     -- redo 落盘 → 崩溃也能重放（持久性）
ROLLBACK;   -- 按 undo log 把旧值改回去（原子性）`,
        note: "MySQL 默认 <b>REPEATABLE READ</b>（RR），PostgreSQL / Oracle 默认 <b>READ COMMITTED</b>（RC）。"
      },
      {
        t: "来回切换隔离级别，观察三种读异常",
        lang: "sql",
        src: `SELECT @@transaction_isolation;        -- 查看当前级别
-- 读未提交：能读到别人还没提交的数据（脏读）
SET SESSION TRANSACTION ISOLATION LEVEL READ UNCOMMITTED;
-- 读已提交：同一行两次读可能不一样（不可重复读）
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
-- 可重复读：同一条件两次查行数不变（幻读也基本挡住）
SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ;
-- 串行化：读也加锁，最稳也最慢
SET SESSION TRANSACTION ISOLATION LEVEL SERIALIZABLE;`,
        note: "不可重复读针对<b>修改</b>，幻读针对<b>插入 / 删除</b>。想自己验证，开两个终端，各自 BEGIN，按顺序执行 UPDATE 和 SELECT。"
      }
    ]
  },
  14: {
    tech: [
      ["版本链", "每行隐藏列 trx_id + roll_pointer，旧版本存在 undo log 里"],
      ["ReadView", "记录 m_ids（活跃事务）、min、max、creator_trx_id"],
      ["RC vs RR", "RC 每次 SELECT 新建 ReadView；RR 第一次 SELECT 建好，之后复用"],
      ["快照读 vs 当前读", "普通 SELECT 看快照；UPDATE / FOR UPDATE 读最新版本并加锁"],
      ["purge 线程", "清理不再被任何 ReadView 需要的旧版本"]
    ],
    code: [
      {
        t: "可见性判断：一个版本对我可不可见",
        lang: "js",
        src: `// rv = ReadView：{ creator, minTrxId, maxTrxId, mIds }
// mIds = 生成 ReadView 时还活跃（未提交）的事务 ID 列表
function visible(trxId, rv) {
  if (trxId === rv.creator) return true;    // 我自己改的
  if (trxId < rv.minTrxId) return true;     // 生成前已提交
  if (trxId >= rv.maxTrxId) return false;   // 生成后才开启
  return !rv.mIds.includes(trxId);          // 在中间：活跃不可见
}
// SELECT：从最新版本沿 roll_pointer 往回找第一个可见版本`,
        note: "RR 下 ReadView 只在第一次 SELECT 时生成一次，所以后面的 SELECT 都看到同一份快照 —— 这就是「可重复读」。"
      }
    ]
  },
  15: {
    tech: [
      ["WAL 预写日志", "写修改后的页追加进 -wal 文件，不直接改主文件"],
      ["快照读", "读事务记下 snapshot_lsn，只看自己快照之前的版本"],
      ["单写者多读者", "读写互不阻塞，但写者仍然只有一个（写串行）"],
      ["checkpoint", "把已提交的页写回主文件，之后 WAL 才能复用"],
      ["何时换 PostgreSQL", "多写者持续排队，或需要多机访问、复制、故障切换"]
    ],
    code: [
      {
        t: "WAL 里的一次写和一次读（SQLite 风格）",
        lang: "sql",
        src: `PRAGMA journal_mode = WAL;           -- 开启：写进 .db-wal，读走 .db + .db-wal

-- 写者提交：把改过的页追加到 WAL，带一个递增的 lsn
INSERT INTO wal (lsn, page_id, after_image) VALUES (101, 7, '第 7 页的新内容');

-- 读者开始事务时记下 snapshot_lsn = 100，之后只认 <= 100 的版本
SELECT after_image FROM wal
 WHERE page_id = 7 AND lsn <= 100
 ORDER BY lsn DESC LIMIT 1;           -- 找不到就读主文件里的旧页

PRAGMA wal_checkpoint(PASSIVE);   -- 把页写回主文件，WAL 才能复用`,
        note: "旧读者还没结束时，checkpoint 只能推进到它需要的版本之前 —— 所以 WAL 文件会「长大」。排查顺序：先看有没有长事务，再看写入速率。"
      }
    ]
  },
  16: {
    tech: [
      ["单线程 + IO 多路复用", "常规命令串行执行；持久化和部分 IO 交给后台线程 / 进程"],
      ["SDS 动态字符串", "记录长度和容量：O(1) 取长度、二进制安全、杜绝缓冲区溢出"],
      ["跳表 + 字典", "zset 按成员找分数走字典，按分数找区间走跳表"],
      ["渐进式 rehash", "新旧两张哈希表共存，把迁移分摊到多次操作里"],
      ["紧凑编码", "小集合用 listpack / intset，省内存"],
      ["慢日志与大键", "大 key 和 O(n) 命令会阻塞后续所有请求"]
    ],
    code: [
      {
        t: "渐进式 rehash：每次操作顺手搬一个桶",
        lang: "c",
        src: `typedef struct dict {
    dictht ht[2];     // ht[0] 旧表，ht[1] 扩容后的新表（平时为空）
    long rehashidx;   // -1 = 没在 rehash；否则是下一个要搬的桶下标
} dict;

// 每次增删改查时顺带搬迁，而不是一次性暂停几毫秒搬完
if (d->rehashidx != -1) {
    move_bucket(d->ht[0], d->ht[1], d->rehashidx);
    d->rehashidx++;
    // 期间：新键写 ht[1]；查询先查 ht[0]，没有再查 ht[1]
}`,
        note: "表很大时一次搬完会卡住主线程，所以 Redis 把开销<b>摊到每次操作</b>里。"
      }
    ]
  },
  17: {
    tech: [
      ["缓存穿透", "查不存在的 key：参数校验、空值缓存、布隆过滤器"],
      ["缓存击穿", "热点 key 到期：singleflight 合并回源、互斥重建、逻辑过期"],
      ["缓存雪崩", "大量 key 同时失效：TTL 加随机抖动 + 限流降级兜底"],
      ["singleflight", "同一个 key 的并发回源只执行一次，其余请求等结果"],
      ["布隆过滤器", "说「不存在」一定不存在；说「存在」可能误判"]
    ],
    code: [
      {
        t: "Go：singleflight 合并回源 + TTL 抖动防雪崩",
        lang: "go",
        src: `var group singleflight.Group

func GetUser(id string) (*User, error) {
    if u := cacheGet("user:" + id); u != nil {
        return u, nil
    }
    // 同一个 id 的并发请求只回源一次，其余等结果
    v, err, _ := group.Do(id, func() (any, error) {
        u, err := dbQuery(id)             // 没查到可缓存空值，防穿透
        if err == nil {
            cacheSet("user:"+id, u, ttlWithJitter())  // TTL 加随机抖动
        }
        return u, err
    })
    return v.(*User), err
}`,
        note: "三个词按<b>「有没有这个对象」</b>区分：穿透 = 对象不存在；击穿 = 一个热点 key 到期；雪崩 = 一大片 key 同时到期。"
      }
    ]
  },
  18: {
    tech: [
      ["固定窗口", "实现最简单，但窗口边界两秒内能放过 2 倍流量"],
      ["ZSET 滑动窗口", "score 存时间戳，移除窗口外的记录后再计数"],
      ["令牌桶 / 漏桶", "桶容量 + 补充速率：允许短时突发，长期平均受限"],
      ["Redis Lua 脚本", "把「检查 + 扣减」合成一个原子操作"],
      ["PEXPIRE", "给闲置的限流键设过期，避免内存泄漏"]
    ],
    code: [
      {
        t: "令牌桶（Redis Lua，整段原子执行）",
        lang: "lua",
        src: `-- KEYS[1]=限流键  ARGV: 1=当前毫秒时间戳 2=容量 3=每秒补多少
local cap, rate = tonumber(ARGV[2]), tonumber(ARGV[3])
local now = tonumber(ARGV[1])
local t = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(t[1]) or cap
local last   = tonumber(t[2]) or now

tokens = math.min(cap, tokens + (now - last) / 1000 * rate)  -- 先按时间补充
if tokens < 1 then return 0 end                               -- 不够：拒绝
redis.call('HSET', KEYS[1], 'tokens', tokens - 1, 'ts', now)
return 1`,
        note: "令牌桶擅长「长期平均 + 短时突发」；要严格的<b>任意连续 60 秒不超过 N 次</b>，用 ZSET 滑动窗口。"
      },
      {
        t: "ZSET 滑动窗口：任意连续 60 秒最多 N 次",
        lang: "lua",
        src: `-- KEYS[1]=限流键  ARGV: 1=当前毫秒时间戳 2=唯一请求 ID 3=上限 N
local now = tonumber(ARGV[1])
-- 1) 移除时间戳 <= now - 60s 的记录（窗口外）
redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, now - 60000)
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[3]) then
    return 0                                              -- 窗口内已满：拒绝
end
-- 2) 没满：score = 当前时间，member 唯一
redis.call('ZADD', KEYS[1], now, ARGV[2])
redis.call('PEXPIRE', KEYS[1], 60000)                     -- 闲置 60 秒自动删除
return 1`,
        note: "检查和写入在同一个 Lua 脚本里，中间不会被别的请求插队。"
      }
    ]
  },
  19: {
    tech: [
      ["G / M / P", "G 是 goroutine，M 是系统线程，P 是运行 Go 代码所需的调度资源"],
      ["本地队列 + 全局队列", "P 先从自己的 runq 取，空了再去全局队列"],
      ["work stealing", "空闲的 P 从忙碌的 P 的队列里偷走一半"],
      ["handoffp", "M 陷入系统调用时，把 P 交给别的 M 继续跑"],
      ["异步抢占", "sysmon 监控，长循环的 G 也会被抢占让出"],
      ["netpoller", "网络等待时挂起 G，不占住 M"]
    ],
    code: [
      {
        t: "调度循环：找到下一个 G，然后执行它",
        lang: "go",
        src: `// 简化自 runtime/proc.go 的 schedule()
func schedule() {
    for {
        gp := runqget(gp.m.p.ptr())      // 1. 先看当前 P 的本地队列
        if gp == nil {
            gp = findrunnable()          // 2. 全局队列 → netpoll → 去别的 P 偷
        }
        execute(gp)                      // 3. 切到 G 的栈上运行
    }
}

// work stealing：偷的时候拿走对方本地队列的一半（runqsteal → runqgrab）
// 阻塞：M 进系统调用前 handoffp，把 P 交给另一个 M 继续调度`,
        note: "P 的数量默认等于 GOMAXPROCS（CPU 核数），所以同一时刻最多只有这么多个 G 在真正并行执行。"
      }
    ]
  },
  21: {
    tech: [
      ["无缓冲通道", "发送必须有接收方配对（会合），发送完成不代表对方处理完"],
      ["有缓冲通道", "队列没满先存值，满了照样阻塞"],
      ["close 语义", "发送方宣布不再发送；关闭后仍可读出缓冲里剩余的数据"],
      ["v, ok := <-ch", "ok=false 表示已关闭且排空，此时 v 是零值"],
      ["nil channel", "收发永久阻塞；select 里对应分支永不就绪"],
      ["取消传播", "context + select，让接收方退出时通知生产者停手"]
    ],
    code: [
      {
        t: "发送、关闭、接收，三件事的规则",
        lang: "go",
        src: `ch := make(chan int, 2)
ch <- 1
ch <- 2
close(ch)             // 发送方宣布：不会再有新值
for v := range ch {   // 关闭后缓冲里剩下的照样能读出来：1, 2
    fmt.Println(v)
}
v, ok := <-ch         // 排空后再读：v = 0（零值），ok = false
// 向已关闭的通道发送、重复 close、close(nil) → panic
// var nilCh chan int; <-nilCh → 永久阻塞`,
        note: "关闭是给<b>接收方</b>的信号（「没有更多了」），不是清空队列；<b>只有发送方</b>应该调用 close。"
      },
      {
        t: "消费者提前返回：用 context 叫停生产者",
        lang: "go",
        src: `// 生产者：发送时同时盯着取消信号，不硬等接收者
select {
case ch <- v:        // 有人接走
case <-ctx.Done():   // 消费者已经走了，不再发送
    return
}
// 消费者：只取第一条，返回时 cancel() 通知所有生产者
ctx, cancel := context.WithCancel(ctx)
defer cancel()
select {
case v := <-ch:
    return v
case <-ctx.Done():
    return 0
}`,
        note: "多个生产者共享一个输出通道时，用一个 WaitGroup 等它们全结束，再由协调者统一 close，别各自 close。"
      }
    ]
  },
  22: {
    tech: [
      ["三色标记", "白 = 还没发现，灰 = 已发现未扫完，黑 = 已扫完"],
      ["强 / 弱三色不变式", "黑色对象不能直接指向白色对象，否则会漏标"],
      ["混合写屏障", "并发标记时同时保护即将覆盖的旧引用和新写入的引用"],
      ["STW", "只在阶段切换时短暂暂停，不是整个 GC 期间"],
      ["GOGC", "目标堆 ≈ 存活堆 + (存活堆 + 根集合) × GOGC / 100"],
      ["GOMEMLIMIT", "给运行时设软内存上限，配合 GOGC 调优"]
    ],
    code: [
      {
        t: "三色标记：白 → 灰 → 黑（简化）",
        lang: "go",
        src: `// 白 = 未发现，灰 = 已发现未扫完，黑 = 已扫完
func scan(obj *Object) {
    obj.color = gray
    for _, child := range obj.ptrs {
        if child.color == white {
            scan(child)        // 发现可达对象：白的标灰
        }
    }
    obj.color = black          // 自己的引用扫完了
}
// 全部扫完后，仍然不可达（白色）的对象才被清扫，不是扫描途中就清`,
        note: "颜色只是推理模型：灰 / 黑都是「活着的」。三色链从根出发，不能有黑对象指向白对象，否则那个白对象会被漏标。"
      },
      {
        t: "混合写屏障：并发标记时指针变了也不漏标",
        lang: "go",
        src: `// 程序改指针时顺手保护：两个方向都照顾到
func write(slot **Object, ptr *Object) {
    if ptr != nil && ptr.color == white {
        shade(ptr)             // 新写入的白对象先标灰（插入保护）
    }
    if old := *slot; old != nil {
        shade(old)             // 被覆盖的旧引用也标灰（删除保护）
    }
    *slot = ptr
}

// GOGC 目标堆 ≈ 存活堆 + (存活堆 + 根集合) × GOGC / 100
// 存活 8 MiB、根 2 MiB：GOGC=100 → 约 18 MiB；GOGC=50 → 约 13 MiB`,
        note: "写屏障保护的是<b>可达性</b>，不负责解决业务代码里的数据竞争。调 GOGC 前先看分配速率、存活堆和 GC 的 CPU 开销。"
      }
    ]
  },
  23: {
    tech: [
      ["WithCancel / WithTimeout / WithDeadline", "派生出可取消、带期限的子 context"],
      ["取消向下传播", "子任务的期限不会晚于父任务；取消父就会取消所有子"],
      ["defer cancel()", "创建分支的一方在作用域结束时调用它释放资源"],
      ["select + ctx.Done()", "发送方 / 等待方同时盯着取消信号"],
      ["pprof goroutine", "按调用栈分组对比快照，找出只增不减的栈"]
    ],
    code: [
      {
        t: "Go：一个带超时的并发查询",
        lang: "go",
        src: `func firstAnswer(ctx context.Context) (int, error) {
    ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
    defer cancel()                         // 释放定时器，别泄漏

    ch := make(chan int, 2)                // 缓冲 2：两个发送者都不会卡住
    go func() { v, _ := queryDB(ctx); ch <- v }()
    go func() { v, _ := queryCache(ctx); ch <- v }()

    select {
    case v := <-ch:
        return v, nil                      // 拿到了；defer 会取消另一个
    case <-ctx.Done():
        return 0, ctx.Err()                // DeadlineExceeded / Canceled
    }
}`,
        note: "context 传的是<b>取消信号和期限</b>，不是强制终止：下游函数得自己监听 ctx.Done() 才会真正停下来。"
      }
    ]
  },
  24: {
    tech: [
      ["GIL 保护引用计数", "传统 CPython 用一把全局锁保护对象内部状态"],
      ["I/O 等待时释放 GIL", "线程阻塞在网络读取时，别的线程可以趁机计算"],
      ["ThreadPoolExecutor", "I/O 密集用线程池"],
      ["ProcessPoolExecutor", "CPU 密集用进程池：每个进程有独立解释器"],
      ["原生扩展释放 GIL", "NumPy 等长计算会释放 GIL，先查文档再用相同输入实测"],
      ["自由线程构建", "Python 3.13 起可选；sys._is_gil_enabled() 检查当前是否启用"]
    ],
    code: [
      {
        t: "Python：GIL 对两种任务的不同影响",
        lang: "py",
        src: `import threading, time

def cpu_job():                 # 纯 Python 计算：同一时刻只有一个线程拿到 GIL
    x = 0
    for i in range(10000000):
        x += i
    return x

def io_job():                  # 阻塞 I/O 时释放 GIL，别的线程趁机执行
    time.sleep(1)
    return "done"

# 两个线程各跑一次 cpu_job → 总耗时 ≈ 单线程（抢同一把锁）
# 两个线程各跑一次 io_job  → 总耗时 ≈ 1 秒（等待重叠）`,
        note: "GIL 让「用多线程加速纯 Python 计算」行不通，但 I/O 等待的重叠是有效的。"
      },
      {
        t: "Python：同一批任务交给不同执行器",
        lang: "py",
        src: `from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor

with ThreadPoolExecutor(max_workers=8) as ex:   # I/O 密集：等待时释放 GIL
    list(ex.map(io_job, range(8)))

with ProcessPoolExecutor(max_workers=4) as ex:  # CPU 密集：每进程一个独立解释器
    list(ex.map(cpu_job, range(8)))             # 函数和参数要能被序列化`,
        note: "进程池有启动、序列化和跨进程传输开销，轻量任务反而更慢；先测再决定。"
      }
    ]
  },
  25: {
    tech: [
      ["事件循环", "一个线程轮流运行所有就绪的 Task"],
      ["协程 vs Task", "调用 async def 只得到协程对象；create_task 才交给循环调度"],
      ["await 挂起点", "结果已就绪时不切换；需要等待时才让出控制权"],
      ["asyncio.gather / TaskGroup", "并发等待多个任务，让等待时间重叠"],
      ["协作式调度", "两个挂起点之间不会被打断；不让出的代码会卡住整个循环"]
    ],
    code: [
      {
        t: "两次各等 1 秒：2 秒还是 1 秒？",
        lang: "py",
        src: `import asyncio

async def fetch(name, sec):
    await asyncio.sleep(sec)      # 挂起点：让出控制权给事件循环
    return name

async def main():
    # 串行：第二个请求要等第一个结束 → 约 2 秒
    a = await fetch("a", 1)
    b = await fetch("b", 1)

    # 并发：两个 Task 同时处于等待 → 约 1 秒
    a, b = await asyncio.gather(fetch("a", 1), fetch("b", 1))`,
        note: "先去创建 Task（create_task / gather / TaskGroup）再 await；直接连着写两个 await 不会并发。"
      }
    ]
  },
  26: {
    tech: [
      ["阻塞调用饿死循环", "time.sleep / requests.get 执行期间没有挂起点，整个循环停摆"],
      ["原生异步接口", "优先换 await asyncio.sleep / httpx.AsyncClient"],
      ["asyncio.to_thread", "没有异步版本时丢进默认线程池，并带上当前 contextvars"],
      ["loop.run_in_executor", "传自己的线程池或进程池，控制并发数"],
      ["慢回调检测", "debug=True 记录超过 100ms 的回调；线上定期测循环延迟"]
    ],
    code: [
      {
        t: "Python：阻塞事件循环的写法与三种替代",
        lang: "py",
        src: `import asyncio, time

async def bad():
    time.sleep(0.5)              # 不让出：整个事件循环卡住 0.5 秒
    return "bad"

async def good():
    await asyncio.sleep(0.5)     # 原生异步：等待时循环去跑别的任务

async def offload():
    await asyncio.to_thread(time.sleep, 0.5)   # 没异步版本 → 丢进线程池

# 开发时：记录执行超过 slow_callback_duration（默认 100ms）的回调
asyncio.run(main(), debug=True)`,
        note: "纯 Python 的重计算换到线程仍会抢 GIL，应换成进程池：<b>await loop.run_in_executor(process_pool, cpu_job, data)</b>。"
      }
    ]
  }
};
