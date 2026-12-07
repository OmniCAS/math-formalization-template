# Lean 工程

## 三层文件

```text
lean/
  <库名>/Defs.lean        可信定义
  <库名>/…                证明用的引理（库文件）
  Challenge/<名>.lean     陈述，证明写 sorry
  Solution/<名>.lean      同样的陈述，给出证明
  comparator/<名>.json    哪个 Challenge 对哪个 Solution，核对哪些定理
```

comparator 做三件事：确认 Solution 里每条定理的陈述与 Challenge 里同名的那条完全一致，确认证明只用了许可的公理，让内核重新检查一遍。所以读者只需要读 `Defs.lean` 和 `Challenge/`，就知道证明的是什么。这两处合起来叫**可信部分**。

规则：

- **`Defs.lean` 放全部可信定义。** Challenge 的陈述用到、库里又没有的定义都在这里，不放别处。从别的仓库抄来的定义逐字照抄，并在注释里写明来源（仓库、提交号、声明名）。
- **Challenge 只引用 `Defs.lean` 和库。** 不引用本项目的证明文件。
- **Solution 沿用 Challenge 的名字。** comparator 按名字配对。库文件里的引理因此要用别的名字：Solution 要 import 库文件，同名会冲突。常见写法是库文件里证明主体，Solution 里用 Challenge 的名字写一两行调用。
- **后面的 Solution 可以引用前面的 Solution。** 一条已经认证的结论只以 Challenge 的名字存在于它的 Solution 文件里，别的 Solution 要用它，就 import 那个 Solution 文件。库文件不能反过来引用 Solution。
- **要认证的定理都要有 Challenge 陈述**，并列进某个配置的 `theorem_names`。只在库文件里的定理停在“已证明”。
- **先编译陈述，再写证明。** 可信的陈述写完就构建 `Challenge`（带 `sorry`），确认它能通过类型检查，再开始证明。顺便核对边界情形：零、空类型、宇宙层级、隐含的实例。
- **改可信部分要单独说明。** 改 `Defs.lean` 或 Challenge 等于改了“证明的是什么”，单独提交，写清改了什么、为什么。写证明的人（或 agent）发现陈述有错或证不出来时，停下来报告，不自己改。

## Mathlib

- 初始化时加 `--mathlib v4.35.0`，或者手工在 `lean/lakefile.toml` 里写：

  ```toml
  [[require]]
  name = "mathlib"
  git = "https://github.com/leanprover-community/mathlib4.git"
  rev = "v4.35.0"
  ```

  `lean/lean-toolchain` 用同一个版本（`leanprover/lean4:v4.35.0`）。
- `lean/lake-manifest.json` 要提交进仓库，它也算进源码校验和。带 `--mathlib` 初始化时，模板自带的那份（没有依赖）会被删掉，要自己补上。得到它有两种办法：在一台能联网的机器上 `cd lean && lake update` 一次；或者从另一个用同一 Mathlib 版本的项目复制过来，把里面的 `name` 改成本项目的库名。之后不要再 `lake update`，除非是有意升级。
- 库里现成的结论登记在节点的 `library` 里（`{ name, module }`）。名字和模块不要凭记忆写：`npm run lean:library` 生成 `.library-check/LibraryCheck.lean`，在能跑 Lean 的机器上 `cd lean && lake env lean ../.library-check/LibraryCheck.lean`，它逐个确认声明存在，并报告声明真正所在的模块。同步到构建机时这个文件要一起带过去。
- 找库里的引理：在包的源码里搜（`lean/.lake/packages/mathlib`，或共享包集的目录），或在一个草稿文件里用 `exact?`、`#check`。`import Mathlib` 的文件每次检查要几十秒，单个文件用 `lake env lean <文件>` 迭代，不要每次都 `lake build`。

## 在另一台机器上构建

编辑、网站和论文在一台机器上，Lean 在另一台已经编译好 Mathlib 的机器上，这是常见的分工。做法：

1. **源码单向同步。** 编辑的那份是唯一的源头，用 rsync 推到构建机，不在两边同时改：

   ```bash
   rsync -az --delete --exclude node_modules --exclude .git --exclude dist --exclude 'lean/.lake' --exclude 'lean/.tools' --exclude public/papers --exclude .library-check ./ <构建机>:<目录>/
   ```

   构建机上不需要 `npm install`：`run-all.sh` 用到的脚本只依赖 Node 本身。试验用的草稿文件不要留在会被同步和计入校验和的地方：放在 `lean/` 之外，或者用完就删。
2. **共用已编译的包，用覆盖文件。** 在构建机上运行一次：

   ```bash
   npm run lean:overrides -- <已编译的包所在目录>
   ```

   它按 `lean/lake-manifest.json` 写出 `lean/.lake/package-overrides.json`，把每个包指向共享目录里的同名包（`path` 类型）。Lake 会自动读这个文件，直接使用已编译的结果，不做任何 git 操作。清单里的包在共享目录下缺一个，脚本就报错；检出的版本与清单不符，它给出警告，这时不要继续，先弄清共享包集是不是这个 Mathlib 版本的。脚本只读不写共享目录，构建机上没有 npm 时直接 `node scripts/lake-overrides.mjs <目录>`。
3. **不要把 `.lake/packages` 链接到共享的包目录。** Lake 会把它当成自己的检出，改写里面的 git 远端并尝试抓取，等于动了别人也在用的东西。共享的包集一律只读，也不要对它 `lake update`。
4. **断网运行 Lake。** Linux 上用 `unshare -r -n lake …`，这样即使配置有误，Lake 也抓取不了任何东西。新项目的第一条命令是 `lake build --no-build Mathlib`，它应当报告全部已是最新；如果它想编译或下载，停下来查原因。
5. **comparator 在构建机上跑。** 工具只需装一次：`COMPARATOR_TOOLS_DIR=<目录> lean/scripts/comparator/setup.sh`（要联网；下载失败会自动重试几次，可以重复运行），之后每次运行时带同一个环境变量。在 `lean/` 下运行 `scripts/comparator/run-all.sh`，把 `lean/comparator/results.json` 复制回来，在编辑机上 `npm run lean:status`，然后立刻提交。
6. **校验和要对得上。** `results.json` 里的校验和是按构建机上的文件算的，所以运行之前同步一次，运行之后到提交之前不要再改 `lean/` 下的任何文件，否则“已认证”显示不出来。`checkedAt` 是构建机当天的日期。

## comparator 配置

```json
{
  "challenge_module": "Challenge.Main",
  "solution_module": "Solution.Main",
  "theorem_names": ["MyTheorem.main_theorem"],
  "permitted_axioms": ["propext", "Quot.sound", "Classical.choice"],
  "enable_nanoda": false
}
```

- 一对 Challenge/Solution 文件一个配置，文件名就是配置的 id。
- `permitted_axioms` 只列这三条标准公理。证明用到别的公理（包括 `sorryAx`）时 comparator 会拒绝。
- `lean/comparator/results.json` 只由 `run-all.sh` 写，不手改。一个配置只有在 comparator 正常退出并打印 `Your solution is okay!` 时才记为通过；每次运行的完整输出在 `lean/.lake/comparator-logs/<名>.log`。
- 有 Landlock 的 Linux 上装了 `landrun` 就在沙箱里运行，否则用直通垫片，`results.json` 记 `passthrough`。直通方式下 comparator 的各项检查照常进行，只是 Solution 的编译过程没有被隔离，所以只用它检查自己写的证明。
