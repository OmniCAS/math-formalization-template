算术基本定理（[[fta]]）有两半，用到的工具不一样。

## 存在

要证每个 \(n\ge2\) 是素数的乘积。只需要素数的定义和强归纳法：

1. \(n\) 有素因数 \(p\)（[[exists-prime-factor]]）。
2. 写 \(n=pm\)。若 \(m=1\) 就结束了；否则 \(2\le m<n\)，对 \(m\) 用归纳假设（[[factor-exists]]）。

这一半不需要最大公因数。

## 唯一

要证两个素数乘积相等时，素数逐个对得上。关键是 [[euclid-lemma]]：素数整除乘积，就整除其中一个因子。有了它，\(p_r\mid q_1\cdots q_s\) 推出 \(p_r\) 等于某个 \(q_j\)，约掉这一对，再归纳（[[factor-unique]]）。

Euclid 引理本身来自 [[bezout]]：\(p\nmid a\) 时 \(\gcd(p,a)=1\)，于是 \(px+ay=1\)，两边乘 \(b\) 就看出 \(p\mid b\)。而 Bézout 等式是辗转相除的副产品（[[gcd]]、[[gcd-greatest]]）。

## 依赖的形状

唯一性的链：[[division]] → [[gcd]] → [[gcd-greatest]] → [[bezout]] → [[euclid-lemma]] → [[factor-unique]]。

存在性的链：[[strong-induction]] → [[exists-prime-factor]] → [[factor-exists]]。

两条链在 [[fta]] 合起来。完整的图见[依赖图](#/dag)。
