/* EON opening screen - the one screen before the app.
 *
 * EON's own mark on EON's own night (#030c1b) with EON's cyan (#70e0f0 / #22d3ee).
 * Nothing borrowed: no shared overlay, no film, no first-run dialog.
 *
 * First painted frame = the Android launch drawable: background #030c1b, the mark at 29.6% of
 * the short side, centred, every ring and beam still invisible.
 *
 * Three styles, a different one on every open (the user's rule, 2026-11-30):
 *   0 orbit - two thin rings turn around the mark in opposite directions
 *   1 pulse - rings leave the mark outward and fade, like a heartbeat
 *   2 beam  - a light beam opens behind the mark and the mark lifts into it
 *
 * Self-starting from its own script tag (data-mark / data-bg), so no inline call is needed.
 */
(function () {
  var STYLE_KEY = 'eon.open.style';
  var COUNT = 3;

  var THUMB = 'data:image/webp;base64,UklGRqwfAABXRUJQVlA4WAoAAAAQAAAAVQAAXwAAQUxQSBoKAAABoHDb1iFJ3tX7vohslLLatm0b1bZt29awetDuHtu2UWiP7Zpq2+Wqroy7VsT7vojI7IiAaNsuWCliMa16NyEhzBeQtyRMSXaqN2zVOynJWQVOyi84lZSyf27TcmQn06AIJMPBWmvsgR+y4CHlnXv1rnbSkVeEkxSYJRd8mQ0ACF345eldu3fxdPSXHLD06wMdHaFlOFsQUacnzgHA1aT7BzQo7YKqRpuFz/6WCwCpi8vYIMPVQEoqPukzAPjvsQnlFPlMNXHsZsOVKbkALu2uQWSE5SsbW8LvADJeG1OMDYIhhau0vP+GD/8B4OauCrb84fiq3qcA0u+vw6aX8CyzdJQVGJgM4PR8G6BPMqnIPVnAxdVB+2PNE2GDV5IhNPJJR4RBKQBS2tkP/TVr8y2Q92h1Wy6pYnGxBz4WGkyCaNh/QN42P13aGBcUAD90tGtCecJUGijTasTQbY898ticYX3LlNFaJvs6+v7bwMcVKeC5j6j9QGFiUbuFTrVR7VZ98Pv1ENR043pq4qD6zDw1M6Dzr8DpPh67MCl4HDjVRdWhtHsqPuzZ/6Gki+fOn1O7yzu0riFDxvVFxZ4FciaR4ane8jvgYCn7KwUi1dr6H4Oe9tr2WT26x0fHRLfoMThx/3dXASDr3T6aiv3d2lxgK5nCPbe9BTwaQ6aKr9aeWwBufT6nTnFXwcsPeOxnAPg8gchQZe+RBWxxrUoK/g88SCS5FVD8npsAvpxTXbFoe3rbSRoGt+oi3Q5kOJXe6jiZ1PgXYDMFXHLcUeAhW3PK08FpAN5OYJ3pTVo7I+ttTAfwSByZCpexebYLB11y/HMAkgaqE1djg0L7wCCKvz8T+LuPDZdzuV+R2VP7O0VfBXYoqALU5lfgzETNHCBiFq0CkEJn0g0/B25vIVK4Tg6y2+o+GAC8pxE1IRd4tYKmZqgTSnnFXIjGAU68AjwXR1KBXIC/4jVOQ0xKCkrBJ9HyLNzeoA6+YMArD9/03FPH0v5Le+/ZfWMbBYk09mlQoyPA0ViV1wEvuvyeUt8CXO/N0fKm7bcfzYA2FZx5YWRQs0iYFPc8cMRmrouPgQ2aR1IoX2wGfq6pWrWkYvOSLADIOPnuiy+/9NKLf5wHAPz3YG3SWdROxoKpNOpPK7+pkG7OYgnwa1nNHKVpfwHI/3ZnzxpFlT7iOy1+7SKAG3uqEActTIcPBZnSDOoSQqqLERrUMxvpZclQpkDTLwCkPdxY7VBtWHr8VwDOLyENwt3AyxTgKtgBTNGyFFUzkdWN1yXRqmzg5Iqgy+ImFDc/IAlAchUyFT4MbGQghIw6Hfq/qBQagxLHgBFqjnscyNkUZMuGB5uWduVv4FIvhWX8HyjoSQYrlgGLNYVB64FdFFDyEeDvDqSZnUIaTlJFtyuxByzkruVsUOscnIg1BPvkRyujopDKs6Z51tFiDK8N9SjwZlCzFGkbmLpFYlA2sFEdxvkW9pHJIAwC1igzTVIqQu3I4PkwsINZoLrYFKvVuVPnzq2LEWm8bsC2/kKsJYPzF1Zec5LMEI6H/oyWXOQewE5loGMOMwxCdQcVpn14KgsAcOr43t6kiumwFerONSAb5CKZkUkLgKHCYJRknY6WgqF5AtilZEnU/amr0Kdv5xUnKTj3ybNuVhKSAX8QVjdHMiGCJ61PSDpYultYzkqDJgBJZCh4y+8PATj90qwxY8aMnv70N7cA/NKHSIHVP4RDTB1CFj9jfal0shc5tW2W4mvrZKwjuRCxl0JXyknFTfU6DWS/NzhO06T68nQAu6NIct4DLFNmxzqlMETnQtxNAUlNgY1KuQ8Yr07UZdlAUivttpGIgiuuAIcUP2ZE/WNdquLILkWtTDzHCkHHrB9NadJ+ZNQSDFPNXLxFBs8bgezZfE+m33/VPAQcjCHucHpZeIz4lHjaulWBpKOu7ciuTiLqlPUR8cF+HFnVBJ9DU3A7J8Flw638qrHH5ijJ+WsrpwaTQfQBppLJHFkhRhIlWJgpbBySamXjUcVaGmVYeQlURF15TVPnr2kvsF/RTHdgryODEMV/x/vsY4o6i+dJ7MD1ilxnG2E1FYzEEeQq2yv33ZA0KAX51ZkqJX1pnYoXwgG9D9fLsV8VH+A3okP4wkEhROBfK1l5thRYx/2ADSRq1IOJ+/ZGk1Crld5obyp2OxgYJxyFi36FGEQGn4e3qle8gS18ILpa1gKuxtiz1j+m4o5o/t8AcLaop92xEPHnrTeYLqhcpvUwxz8gZA0ZB4x0yKR7kVeLm+MKhHopAxvzMYCbP3y6hww3N0y8eB5XSzvak0V+RBJJB2ptC6vWIbsqR/E5fi7CzfVv63dTsrfBg8BPEysZJDzHBZMttOUq2IE/Y4RwNJyGvR/gR8HtOR2JxH62caFiqwa9DjwbdDrzvolvDGsWV/Em5Fbgg/ATDiXjd6Y5qpePpRzXTIQac7mHAO85VuA9nhMUcwJPMhdBg3C7D/dsR3D8JN7gU2a8ZbXluF5BelGuga+t6xWlQf7St/iAUxtgEtfGDhRY2E4mI6ATp7fxIVdh9QxncfEZcIn9+EQyal6gpXzs5DQOVyuRJCGK/YiHOJQxQC/hszRpNy7GkSBBgXQs0FABdnAaizTJYAWvYC+n0UBH8k17tDT6TqUI/WEI339EpAmz0bA1ORl6LWwdGdSvBIlwdZSMtPBYnzAC1A9pXYRLVVB0muXN+j5Ke53C5Sn65+J2WzeS1AqY48lTlGBxVBi8WrDLU7nI6my/cKMmH11o7smr8Vnk2wP//Ok5ADe6eZveMUTkwQNzjxWG1QLI/riWp8wmvJfVgq8nvle27XsPLK7jpVelLXlZ2RRDCssqLKQ/296Ha7pVWB1xvzsGJ/mpKTuGT3U7BjXSCcfuxq8j7gOs0O5u1MLvTiwMh2VPW7fKanZiujfh2DV6F8vbrlEzKj52uL7/9rjD1RR+duPrx4weM3rq0w09duRtN64H6D9ymEmm9/cPAtrIwUVqv1FO4an7vJES5VhJ+ijHxfT1EZn0EpGZPt5/aTnv9RGZnvXRoxqQ+rQ6TfR4wC169MRxR4C/ujl+wSXS9dSXNtKVLpGuR34cGO1hTffeY/wfVr5bVO79XHVrIslwZYMOs3NE1qj0WXaC4F1uIhG+vBs4FDAFK18GpvjSrRGOt7qTmcOxgkdSw8FOZiKZ9KdIumAy5JwiRZL8nXhFjnyezkWYhOeTxIjnBp8D1sPup54R7392LvB3X/cT2og3oma5OBBHhvtpcuR5+hCvJ9+RbuLjlD7SbTzcKNwZ5OX2404gDzc1d0TNy63SHdCPxxuwCJPn27qwjr8pvH/v8WYxvK/cb0ENL7eg4bWtEjvHl/V8Y9txZaruxjbcU3U0cDX5/kkNSrndLvdZ+MxvAIBflpRmt8vhpsQcvzfhksiIgBMXvm7t724niSLmGXz/h4HfGgFWUDggbBUAABBJAJ0BKlYAYAA+IQyEQiGG/3oGAIEtgBkC85ec9k/IX2May/Y/5/+qP637XeoHqfybeavmZ+AfqA/QHsB/p3/qP7n7Y/9V6j/2A9Qf9E/u37D+8N+IHuJ/tvqAfzf+2f//2hf957An9e/5PsAfzr/M+qj/pP/T/pvgO/ZP/3/6r4Bf5n/Z/+9+f/yAegB6if8A/eruKP67+AHfj/N/xM/bH1Z/D/j/6v/TP2J/ej/R+/l+6eKjoD/SeRX67/eP7F+3vpR/hfAH3r/z39F9gL8Q/jP9//Mb+zfuL8ontf2zeEdlX9r/2/qBenHyr+9/2X9z/7V58f8r/N/UX8Z/k3+o/Lf6AP4x/Kv7n+Zf9k///y9/a/654g3z7+mf2P+q/tf9AH8W/mn9w/qv7Z/6b/4fZ1+xf6b+zf4D/i/6P2R/kX9H/z/+R/b/+9///8Af4x/Jf75/af8J/zv73//v+99ufr4/VL2Kf02+8z9///+owzpwgtmR7VvOGe4d2YCVtFTZOh8Crz2e20yMejQ4K2EAug1NcH1Umbe+Mmrbd4ur1eOAHwHdqexbNTelcbIuDXDq/AozKSp7G6JBz/ff8VUM0Ho979+4K+M36FjpoLAGumtK+qyFvJ/zoMor6to16D/WmNIPwe9KARCTxQ9hdLJsYFDFxkN9+RNgCCfqzn/AV/BvGf/p0eHATesbSrvFKaqnh+OUqjyHfvJb8jUwDd/TVhlTUVfTX/cdZ52wQ6wsc1ng4qfmV8K+tST8jN/j4Yv2Br/hCHu8e2LwGbrU5t9gAP7+tcf5c3vNSgvQTpJxImEd0t3f3K/9vj0z1YCegMfy2mfiogUQ0QFBDwmQmQ2YjNsDzA+I/ETlduDXvWeGy0/MRalj3eGdoKZm1GYWmdMFpQ0Wa50NuszhdfIdhoXNKNW4HRkmy+igavyuj3BZSE3KXELSZPJHr37FmdbjE6MwIf8rPKnAbJ3WxfYFP3NjpbwhVzlEPcmB4T4R9gVW6WJGaKbZks9c+Y2lpefwvSfAugouxI0NNMJ6PbM6E9MHE+0jRPCM72pw7Vbh0S3vOjGRhv2E1APtYL6nTLz7QjfHl4fMMP5AdTZJXHp1aYOObZ5PKCuRADRH7RDtduf5Xgqt7uwQWp9Eh9SeWsuhJGaHIwrjPEDkegl2Yoc+B3SegTSxV4C1G4Bh9qPOMwv2QH+ucsphzmLG7rNpM5ZmzyrgPwNnI+fixnR6XAv4YOilxQzzrQJOXDIYWzsSKYeYEEB8jUTmiAuUQ6Gu+60UJgjAzjbHjFmZjs4JfMh66vzZZA3R8H4cOKxZqAYegxS5ceF/+QGSY2qYKPGpobTjhacTWuYHUNyrjWlqlvS6xqA5l3NEZMnhBEi86n4TdIhowX3/gDMgRWCzDZgS0dKbmqO0a0nYH3cjxgOJfXGahxL726bBFNBF8grOJ2C9+WfsV6d46xLOoSlj3bKwHTyjb5cv+38cOmxi4cWYR7BAJ/UbSaZQUqn+J+RBWOnKG/Ot1f0B5pL8t9RXWPsPVGKr55KBwam51ZKSUuvSSB/r5doW1LNLL9BOeaoDfvNMrnUKgsE2eeL8bxqN9NHItJTWdC5CMdoHwy09/Jdu3EvnP0g0My/yN+uN0FyE7gkxbkpsxydJSgz0QSUnFEmzS75GGYO9fNzll+iPulvItYXWIqD0Vpxlvr2dLD4tC5w2UbnbkMbN8PE2uLJn1UyZrFD+1Wo1c3V2YrvdP3MGX3GJpieHx4MVaEUShKcFSlzMAu6HVsWpqnKaeQKWceA7NfkA5k7gA2/nGPOvhNNUitEb2avXjXaAfFn/nWDswTFd6lfQcRTU49YaZCuR1U1vPF7+qTn4lnaFdf+HO1Wv4hbj4r/6t8mXOGUD+NODnmBd4UaBh1gqMbUuV1kwTIxyW9uaDo5MII270RE+8Ef7obcmcx2TkqGkVYzhvD8RLLBOfRVNtTnLjqBftob81NJIR3Atz+HccThxb8rkb5HzYxB1o+yBjd2OKM3F96Lb6pdyN3FVkj66ob8jOCsws+PqT66uZw2H2IXwBkiduz+Zw6/cYEMNnfjt/wwUHSG4gITyImCrGA9WT9rvMHp2Go9A+jB6R9P+Ga3DSkfoqez2nGj3UOM9QUgmNORyHZVbnhpARN6F6CzhceiiqZSjbmWgghX+71c5GEMLx/U+iZeoqcBLwU0V8U4y2rYjNReBmu7bvNUTRsavP4FotaPVjzvMn3CZLM1MnsOpwoGRlMPHaKWUcRKstj94ztsQn6vuqlmXtE/DtHNNl4MJGMPGvmkvNZN/DtjXSISQ/nmGvOjTkRULW8Tcir0/MjyYLrsEa57p6V8LdcUlOKko5W7fxM3r+ex+SHL8f7UPqNRNov31sFT+EtCWEV0vejm++kfuJg3aEQdUyifG6NRNLto4ScrK5RA7MLD9XO/Y9h+nD55wxvKw1aYIwrkIVOj3YKUqCyL7xhP688g8pHWyVPwr3iCXaAIVik+cRKD9I4lPpVKx8ATqp4uZxQ2FrHrnKhCV1knhC3PdnH+YklUUgXsHYQnvP8iVxlY0l5oaEuZBVW5E4JmEkzbwbjWBkrzvFRHVbmI2TmRcwIsMH22Ec8AtDcUA50H2p30jBx2APziVsPCEQ58fo4y4KTljkuwwURSurH20Io2CAfVao3/ObKRprdo8jSlSqUFuIeiin51J9psC94XgLvt+fZq1qo/SBElQls4e24E+B8Q0Sv2s5AobkaDLOzreHNavR8L81MamGdiHdAibYjJwtkpb6CPO8PpZDPLWPrsYnayd9j79VwiL8EowNii1+ihBgK3ZgnaWpSMkwLNdY6mMWTPJNwqPGz/rogaQS3H4CdSAuEYIAzRGMF9dWcJEHeXYm3UouGxwLCJb6p6YgBiP1DSMRYidtCeOmLsZqvsB0WMOw2m0rxc9CwZiM0uPALflCDj3xqLGgkux/fWeLVlfd4rmExGlOy1zfL0alWbMXX8GyqCyhVfnxTvM6SVaOje9hdpq/VSunCoEqJqiI526Vuj5Txy6ScPbH9wCONUAZ1P+HGYRI35u7wBNE8rEOxg9e8GXldc2FKgDXpshhITtYMNK2h60MZZsDuzH01hfsA1Rlc8rbn2ymqxUxSQ1LGLsBXF4Gy9D0ZEc27M3iMEcgay00NBlv19hkaZa+HDs1bjL6hbX3ymliscFcao2eyyKvdrEdPIoZx42NFn7L7fYzuYCPHvuU2O1qNREpw4EfLkBYmXGFVBlaC5zOW0ta+rz91ReV0MF4723VxDdizgh1z82oZbLWGDSmTxMFy/eJkRgiXjJ0jxaUt9hOwdh8yxdHfumPpelng6iZ7296/xi7B2nntnUCgANga096sKEhqa36xTNw7DUoUu8R84tdTsB/GOLdlk9urL5Q3dp/sEVSTYis+sHXpUnFiS/e+VBH+b1RbPfXJ1z9PkXBhYxtCIy8sc+XxwU4DajCdISvGz3mDKNGdrQqCl8mLCKmcv6svsYyh04oGDo+nh3aRCuDcqwB2WoFONuycWIsYtIyM+K0Kmggi8y1nVpy86APvMA8CsmCQjhCq4g7TYfjzXSlDLzfUfX25bRJf8EPEQdqCKTXxVZ8L0uaptymGwKwpGII8ywEphS34NJeCPjml4E+pboIXnt4k9FXWXpxQ2G8YumND1mUZ4gmkP41gu/vIEGfad6niaLEU++8uV5ZgJm+ShbRgiW+uK3IoG7gBOGHxwCvmWXk4no4slLATqh7JkLnv+6Rv7XYAka8He3+k/aYtEfrPy+xaF3ebho6UorNUwoB/A0Sk3teN2NAJyCMXGdEh0w1TXwtdL/pnP2v3GoKCQiOoDRPp9hT4Gxg2kgG3SyJtXKUSnyqz3oVPFfXA6mqWJoR2LjTZPJCXOSEFB+9ALoQI6Xu4s5HfDz/YfrnhuarBLzpDSTGaqhsXqeXMllnLAOhrpkZzMUMCNB3qhMirq2TOBHVCXxX9+dUp3AqnyB0B3Mae/nPgHfW8mfiyqNfnXrKntr0w/4fwPf0Rsi9PZznN7VXN5ruHjjCbfMYPYd7x39jjnh52kU3gIYl/j7FBV2uL7sJQjDgeTQBTN6hIMu537rz+Fv3LcwxKEAdJHMb819vMDAfCFog/LrjNkjzErQXLBMMwgs0NOSRishfVI1Z8jckHdPo5ZIw+l30RDOiKPLYornkmd8xONHRyi+1mszVR5qEGGezIFx+zTn35TpQBJrO+/Hk+9dPJ5FdJCc551X9DMUjfycz32fo/BFKHuqsjf20CQV20WbGb/nsggmPJ5Vt0IgPbh0yUA4MO4o5BM5FQhRsZn1YQW3h8VKD+4xYkzaj8GjqVssWg+ETSjyBL9+mh5j8t9qETimQJYbIfABMCDsj6hl/ogDoTGcT292d4+hxSfQL7OpsKj5ePtLPJelmD+opvTN0EC/BIIxRYDMCSQOXqgFKqCWqS7HL7Ds9hZPH01MATwMXKNHs/y7NqgMIETVxFEYaxtGJA3lUFerrcO3JH/58gzhMtAkJiuXi6QkpttJSmTRjaRGu+RH7WkIqSUKeiF5BiXfi49FId+QYUGCiNs9rAjyjh4iEZs1DlKcsAVc00yzd8Cwumd8ghebf6q46HhEDhCjbt9rKtiUosfd06UQeRVzxbIbEp+cmmVnKoI3dCauhiswai/3hc0T8IB8Go7HbIDiOg6movbIWo3yiOZvTetjCMHlc7jAZLvvigoNGxwD3QMmfCH6T47B9aPEsZEeA7ZvwEmRprfCNu68ATeErHZ3m1Y152BOn1VzAVA9H3qgFpKBWlJCZk5ReiV/gla3P2yV0PXeB3lhuiJacD7MZqOQWoxbFVMibFda00xMuwvtNQ/PYZiWoH5tJ+3FoAe7KB/YPFoSUIKotsaeKgjChRW9KtBlfVr537Wehc8SFj4vQHoVc4pDjUlnlDGPoW1erWUHd2C3cOziqIryYubNacSdk5v+Udhuky7vdXYnwH7sl8Dvj58RLLYBD5/Dbk+QG20W2xPdp7h5JzWnM8al+5JfCnmwaXPXsCFm9sEOO3WsucihIXIu/zU0cMSgD2j/beFalzO2AkKyuJI1VcJD4ZHNwOiFzEHAuiTISYphP/ir+8Wle2q4EkJ755YPo8f29pTW6wrMijuRGNDs+E7AIpm+dQ1/IdzTCYiJ9fIETMjGQizSUoFOWNQTIzdmOHpmBngD2BDn5jVZOPYPOOoQdGmiHTgwR5Y8xcbDda7oRfIfpLUnI9+EX9Zlm2zFr/XlVNiPone42jgQ9XDQ7b0ZipjwYUATUN8ynQ7xiiqSFbFJYHMBtejvwPgt8/SxmLeDOUQv82fAfX0Soszcf3Ts0cpKKXkRnV02PZT6lIGQZ8u9awYolm5u+NPfAvTTjt0He9trLx8OIEuHjiuay0RGQf/GgA/mutiBnUO2meI69JX8VsEgD6ZDVf/whJCq5S6fdAouP+PIqhKHniRz1X031+ROrOwXSpXcnz8jTurL0ooTfcQSS1tbUl+dr5Q4Ht20wotg2R/aErpd9mIXrM6nkp+RqKFu0GaTRE9edbkZIm5nJ9bvXxrzTtob5N5/mZQ9ocwiSnuNc1LnwISgKZO/Ke6XD4HM8noAxLVgUuiz3mcwnFcdTqs9y1XQhm1PEqOnosDgEJ1zJvLLNDXHvoWrOfrMWKN27aJEXf6IQLWhPBn5rK0/BRuWvT5oXl60v9Tu7K3njNe7ZQhkh2QDOpaZW2Qzo5qJ58c3eRxpkniFI9hwuUIUsvb2x25BUBaTxqq9uKe3VnVS924Isccw0zPl3QIIP86lIWp15Vl6R3pwVl9ciMwYhg6/LXIANMkz4qlFiw3DXcKYDlgeK1LeGx4xzXhsfaDhi7s/8cIe+D+k3+Ms9cEToH0yVEO2onTOq+m3VDmbfVrOjZJ+uSydqggRY/CrKIcV1ZpjfkmNbsfaM1cJeaSa94DM3GcReIT/PrWZAnRhFw9iYst578vfEMmfk3EF1d4O32m1X4TajB01ZXYt2O7mmDmVAneDYmaQfvkbu7m0cvBbhxdRuL9z/ZM7pPOqWDwXzOw3Zfk/W6UL67cHYHRUsfm3GBxE16tpyriBaEKodEVBZReZNHHE580fIejVJ3dKWHkP6t8qCDrmkiqY14PuxCDshyuH1VpnkOQ8tB+I6y2WzOXp0a5+rwHBKY3t+Ak1ny0Iu5EpAB1qp0m/pQR0iJ6YiFAArW1aKP3cPzmghya4dfb8cKv/OSFwVkDQ+bhq13XBz+nN3t67JZsPc/Sl5o3N1i20Tldr3OP2Rf7eBP2YrEAa5j3QlwexIHjE9VUBQT3v8q/SqSBIcnryNTRUqPbwb9OaKEXlqvmj1sobL0LAxHhMX7o6h37I3thgL584PLTKVciG34vVqJXPczWk6p8tOGYlujDpzsGh+J5sY8Cz7qGQu+vltKb1I7zXB4IOykfu3aMI8jRTWKanYlVrwaGN75R4ms5qf2xfExcJYOVnv7mEKhjPngfgh0hHHn8Ncja66saMA00UI48qLtMNfL+bynocVr0n5Cn9DXR5Fs/y6nhR78HCHM7oR7mnJe4AkR45AfgzZmtGjJJv1PpHTR7EtbwCd98czGdG3dFwGTu2S8KHZVITq5D2yj4Yn9ufQHOfthr/JHx2e9PisUdFgX/45LZzD4Ic79tFmsmQ8eva4q6e68/s+XuquXUHxwCbCCEWndrl4n2tFgAIH/cSXUPW3d0A/XhEPTHlEpDrrJimCV3hZZp6t5dCBbYpkhyrmoGKjMq0WD1cVg46KDhcVs2TOry2j5RM53TI/wgKfD44dGoNwpp9oonj10Lyq1ZErTj0t8lHLbLKD51nfPndqaIpCThMOolDEmTAPIFK50Ytnb4vKgeYylPZ9QvJsU0EmK0MfqajTzOPEj9wMevFaL7LOwchan9dkpxecMqLsQytdhMMXLY+hk+CSFvtPW3UVz2WPeltjv5mUZvChdsk/foEq6KC3/7LTpRgeowqEw8Sbb6nK0gJoPeMwEUYKAod0hApavIx9FXJu2xfqmtoWGejzH2TeQlHczenicviWvoeexDmgXo3syAgieMC/LrsZ7s+dLcEbGpHi3kRX0X2GgZqddifUtrlNVptOesJP+Nlg9Kq3BGLm+arS7Z28M4HUwK1Hg5tNaz9Z4XBTRifny+on4isZNuyDXKNO7RAb8OwoBEe1I1nOOc3St/N9YDPDab3hJhNC+LyfDovLtoeaHB/RoxRbBU+oYgeJenfrCvTchE60nBrr4gMOZicq4bpki3mtCsQ4BkoFtkhs0FElJz7T//34TwAAAAAAA==';

  function nextStyle() {
    var last = -1;
    try {
      var v = parseInt(localStorage.getItem(STYLE_KEY), 10);
      if (v >= 0 && v < COUNT) last = v;
    } catch (e) {}
    var i = last < 0 ? Math.floor(Math.random() * COUNT) : (last + 1) % COUNT;
    try { localStorage.setItem(STYLE_KEY, String(i)); } catch (e) {}
    return i;
  }

  var cl = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var sg = function (t, a, b) { return cl((t - a) / (b - a), 0, 1); };
  var eo = function (x) { return 1 - Math.pow(1 - x, 3); };
  var eio = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

  function play(o) {
    o = o || {};
    var done = false, root = null, raf = 0, t0 = 0, hard = 0, prevOverflow = '';

    try {
      var calm = false;
      try { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

      var idx = (typeof o.style === 'number') ? o.style : nextStyle();
      var mark = o.mark || '/eon-mark.png';
      var BG = o.bg || '#030c1b';

      /* On Android the platform's own splash icon is 83 dp of ink, so the app's
         opening screen draws the mark at that same 83 dp or the hand-over pops.
         On desktop web and the Windows shell there is no platform icon to match,
         so the fraction stays there. */
      var NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
      var H0 = NATIVE ? 83 : Math.round(Math.min(innerWidth, innerHeight) * 0.296);
      var W0 = Math.round(H0 * 303 / 337);
      var DUR = calm ? 0.60 : 0.90;   /* fade completes here */
      var GONE = 2.50;  /* the ceiling: the mark is never held past 2.5 s, painted or not */
      var SPEED = 1.95 / 1.15;        /* the motion windows were authored for a 1.95s screen */

      /* the overlay is fixed to the window: suppress the document scrollbar while it is up so a
         desktop window does not shift the mark 7px left, then release it in finish() */
      try {
        prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
      } catch (e) {}
      try {
        if (!document.getElementById('eonopenCSS')) {
          var st = document.createElement('style'); st.id = 'eonopenCSS';
          /* The CSS backstop hides at 2.5 s whether or not any JavaScript runs - a blocked main
             thread still gets the page back. The JS below takes it down earlier, when the page
             reports it has painted. CSS hides late, JS hides early, neither depends on the other. */
          st.textContent = '@keyframes eonopen-out{0%,60.8%{opacity:1;visibility:visible}78%{opacity:0;visibility:visible}100%{opacity:0;visibility:hidden}}';
          (document.head || document.documentElement).appendChild(st);
        }
      } catch (e) {}
      root = document.createElement('div');
      root.id = 'eonopen';
      root.setAttribute('aria-hidden', 'true');
      root.style.cssText =
        'position:fixed;inset:0;z-index:2147483000;background:' + BG +
        ';overflow:hidden;touch-action:manipulation;opacity:1;will-change:opacity;' +
        'animation:eonopen-out ' + 2.5 + 's linear forwards';

      var NS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + innerWidth + ' ' + innerHeight);
      svg.setAttribute('width', innerWidth);
      svg.setAttribute('height', innerHeight);
      svg.style.cssText = 'position:absolute;inset:0;overflow:visible;pointer-events:none';
      var cx = innerWidth / 2, cy = innerHeight / 2;

      /* the beam (style 2) sits behind the mark */
      var beam = document.createElement('div');
      beam.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + Math.round(W0 * 0.5) + 'px;height:' +
        Math.round(innerHeight * 1.2) + 'px;margin:' + Math.round(-innerHeight * 0.6) + 'px 0 0 ' +
        Math.round(-W0 * 0.25) + 'px;background:linear-gradient(to bottom,transparent,rgba(112,224,240,.30) 35%,rgba(112,224,240,.55) 50%,rgba(112,224,240,.30) 65%,transparent);filter:blur(14px);opacity:0;transform:scaleX(.2)';

      var glow = document.createElement('div');
      glow.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + Math.round(W0 * 3) + 'px;height:' +
        Math.round(W0 * 3) + 'px;margin:' + Math.round(-W0 * 1.5) + 'px 0 0 ' + Math.round(-W0 * 1.5) +
        'px;border-radius:50%;background:radial-gradient(circle,rgba(112,224,240,.20),rgba(34,211,238,.05) 45%,transparent 70%);opacity:0';

      var box = document.createElement('div');
      box.style.cssText =
        'position:absolute;left:50%;top:50%;width:' + W0 + 'px;height:' + H0 + 'px;margin:' +
        (-H0 / 2) + 'px 0 0 ' + (-W0 / 2) + 'px;will-change:transform';

      var mk = document.createElement('div');
      mk.style.cssText =
        'position:absolute;inset:0;background:url(' + THUMB + ') center/contain no-repeat;opacity:1;' +
        'will-change:transform;transform-origin:50% 50%';
      box.appendChild(mk);

      /* rings: two for orbit (style 0), three for pulse (style 1) */
      var rings = [];
      function ring(rx, ry, col, w) {
        var e = document.createElementNS(NS, 'ellipse');
        e.setAttribute('cx', cx); e.setAttribute('cy', cy);
        e.setAttribute('rx', rx); e.setAttribute('ry', ry);
        e.setAttribute('fill', 'none');
        e.setAttribute('stroke', col);
        e.setAttribute('stroke-width', w);
        e.setAttribute('opacity', '0');
        svg.appendChild(e);
        return e;
      }
      if (idx === 0) {
        rings.push(ring(W0 * 1.35, W0 * 0.62, '#70e0f0', 1.6));
        rings.push(ring(W0 * 0.78, W0 * 1.5, 'rgba(34,211,238,.55)', 1.2));
      } else if (idx === 1) {
        rings.push(ring(W0 * 0.62, W0 * 0.62, '#70e0f0', 1.6));
        rings.push(ring(W0 * 0.62, W0 * 0.62, '#70e0f0', 1.4));
        rings.push(ring(W0 * 0.62, W0 * 0.62, '#70e0f0', 1.2));
      }

      root.appendChild(beam);
      root.appendChild(glow);
      root.appendChild(svg);
      root.appendChild(box);
      (document.body || document.documentElement).appendChild(root);

      try {
        var full = new Image();
        full.onload = function () { try { mk.style.backgroundImage = 'url(' + mark + ')'; } catch (e) {} };
        full.src = mark;
      } catch (e) {}

      function finish() {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf);
        clearTimeout(hard);
        try {
          /* the frame loop has already eased the opacity to 0 by DUR; this short fade is only for
             a tap, so the screen is gone at ~1.95 s and never lingers as a second screen */
          root.style.transition = 'opacity .16s ease';
          root.style.opacity = '0';
          setTimeout(function () {
            try { root.remove(); } catch (e) {}
            try { document.documentElement.style.overflow = prevOverflow || ''; } catch (e) {}
            if (o.onDone) o.onDone();
          }, 190);
        } catch (e) { if (o.onDone) o.onDone(); }
      }

      root.addEventListener('click', finish);
      root.addEventListener('touchstart', finish, { passive: true });

      var frame = function (now) {
        if (done) return;
        /* the clock starts when the surface is actually visible, never at construction: a packaged
           window can be painted while still hidden, and a ceiling armed then could fire before the
           window is ever shown */
        if (!t0) {
          try { if (document.visibilityState === 'hidden') { raf = requestAnimationFrame(frame); return; } } catch (e) {}
          t0 = now;
          clearTimeout(hard);
            }
        var t = (now - t0) / 1000;
        var fade = 1 - sg(t, calm ? 0.40 : 0.70, DUR);
        var ta = t * SPEED;
        var grow = eio(sg(ta, 0.30, 1.15));
        var S = 1 + 0.34 * grow;

        box.style.transform = 'scale(' + S + ')';
        glow.style.opacity = 0.95 * eo(sg(ta, 0.34, 1.15));

        if (idx === 0) {
          /* orbit: the rings turn, one clockwise, one against it */
          var a = eo(sg(ta, 0.32, 1.10));
          rings[0].setAttribute('opacity', a > 0 ? String(0.85 * (1 - sg(ta, 1.30, 1.80))) : '0');
          rings[0].setAttribute('transform', 'rotate(' + (a * 46) + ' ' + cx + ' ' + cy + ')');
          rings[1].setAttribute('opacity', a > 0 ? String(0.55 * (1 - sg(ta, 1.30, 1.80))) : '0');
          rings[1].setAttribute('transform', 'rotate(' + (-a * 34) + ' ' + cx + ' ' + cy + ')');
          mk.style.transform = 'none';
          beam.style.opacity = 0;
        } else if (idx === 1) {
          /* pulse: three rings leave the mark, staggered */
          for (var k = 0; k < 3; k++) {
            var q = sg(ta, 0.34 + k * 0.22, 1.05 + k * 0.22);
            var sc = 0.75 + q * 1.35;
            rings[k].setAttribute('opacity', (q > 0 && q < 1) ? String(0.8 * (1 - q)) : '0');
            rings[k].setAttribute('transform', 'translate(' + cx + ' ' + cy + ') scale(' + sc + ') translate(' + (-cx) + ' ' + (-cy) + ')');
          }
          mk.style.transform = 'none';
          beam.style.opacity = 0;
        } else {
          /* beam: a light column opens behind the mark and the mark rises into it */
          var b = eio(sg(ta, 0.38, 1.15));
          beam.style.opacity = String(0.9 * eo(sg(ta, 0.38, 1.15)) * (1 - sg(ta, 1.25, 1.80)));
          beam.style.transform = 'scaleX(' + (0.2 + 0.9 * b) + ')';
          mk.style.transform = 'none';
        }

        /* the overlay's fade and hide belong to the CSS animation above; the loop only stops itself */
        if (t >= GONE) { finish(); return; }
        raf = requestAnimationFrame(frame);
      };

      raf = requestAnimationFrame(frame);
      /* Come down when the page has actually painted, not on a clock: an overlay that
         hides on time over an unpainted window leaves the person looking at a dark
         screen with a green report card (PRISM, 1193 ms). Two animation frames after
         the document is complete is the earliest moment the page behind is on screen. */
      hard = setTimeout(finish, 2500);
      (function waitPaint() {
        if (done) return;
        var ok = true;
        try { ok = document.readyState === 'complete'; } catch (e) { ok = true; }
        if (!ok) { setTimeout(waitPaint, 60); return; }
        requestAnimationFrame(function () {
          requestAnimationFrame(function () { if (!done) finish(); });
        });
      })();
    } catch (err) {
      try { if (root && root.parentNode) root.parentNode.removeChild(root); } catch (e) {}
      if (o.onDone) { try { o.onDone(); } catch (e) {} }
    }
  }

  window.EONOpen = { play: play, nextStyle: nextStyle };

  try {
    var cs = document.currentScript;
    if (cs && cs.getAttribute('data-mark')) {
      play({
        mark: cs.getAttribute('data-mark') || undefined,
        bg: cs.getAttribute('data-bg') || undefined
      });
    }
  } catch (e) {}
})();
