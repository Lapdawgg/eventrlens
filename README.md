# EventOwl

![EventOwl](og.png)

**Your MT5 trades, broken down by economic event, session and fix window.**

EventOwl reads the closed trades of your MetaTrader 5 account. For each trade it shows MAE and MFE (maximum adverse and maximum favourable excursion: how far the price went against the trade and in its favour), the R multiple (the result divided by the amount risked at the initial stop loss) and the major economic release and fix window near it. It draws the equity curve with its maximum drawdown, breaks your results down by session, symbol, direction, weekday, hour and magic number, and says in plain words what stands out. A read-only panel. It never opens, changes or closes orders.

Documentation: https://lapdawgg.github.io/eventrlens/

- [Formulas](https://lapdawgg.github.io/eventrlens/formulas.html): every number and how it is calculated
- [Verify in 5 minutes](https://lapdawgg.github.io/eventrlens/verify.html): check that it only reads your account
- [Guides](https://lapdawgg.github.io/eventrlens/guides.html): MAE and MFE, economic calendar tags and the R multiple in MQL5

## EventOwl (Free)
- Builds trades from the account history: partial closes, netting reversals, separate commission deals and swaps
- R multiple of each trade from its initial stop loss; for trades without a stop loss, an optional 1R: a fixed amount or a percent of the balance at entry
- MAE and MFE of each trade in price, money and R, as far back as the terminal's M1 history reaches
- Spread at entry from M1 bars; slippage of pending orders, the fill against the order price
- Each trade marked with the major economic event within 15 minutes of its entry or exit (rate decisions, US nonfarm payrolls (NFP), consumer prices (CPI), PCE inflation, GDP, retail sales, jobs), with its session, and with its fix window: within 10 minutes of the Tokyo fix (09:55 Tokyo time) or the London fix (16:00 London time). Inputs change the 15 minutes and switch from major events to every high-importance event
- What stands out: the top and bottom group by mean R, each with its trade count and 95% range, and your trades near major events compared with the other trades, in plain words
- Equity curve of your closed trades, in money or in R, with the max drawdown marked; profit factor, max drawdown and the longest losing streak
- Breakdown tables by session, symbol, direction, weekday, hour of entry and magic number
- Period filter for the Overview, the trade list and the Breakdown tables: all time, this year, the last 90 or 30 days
- Trade list with every input of every calculation
- Audit CSV export of every input and result
- Export for phone: one HTML file with the Overview numbers, the equity curve, What stands out, the breakdown tables and the last 50 trades, laid out for a phone screen. No scripts or links, and no account number or name unless an input adds them; copy the file to your phone in any way you like
- Reconcile view: totals compared with the account balance

## EventOwl Pro adds (30 USD)
- Breakdown by economic event and by fix window: hit rate, mean R with its 95% range, max MAE and net result near each event type
- Event Radar: upcoming major events for your symbol and open positions, with your own past results near each one. Alerts in the terminal are on by default (an input turns them off): 15 minutes before an event, before an open position enters your news window, at 80% of the daily loss limit and, if your rules forbid weekend holding, 30 minutes before the weekend close. The same alerts can go to your phone with MetaTrader push notifications (off by default)
- News reaction: how your chart symbol moved 5, 15 and 60 minutes after each past major release, split by better or worse than expected, with the past tendency; past reactions, not a forecast
- Prop Guard (it warns; it never closes or blocks a trade): pick your prop firm, program and stage. Presets for 8 firms: FTMO, FundedNext, The5ers, FundingPips, Alpha Capital Group, E8 Markets, Blueberry Funded and Audacity Capital, each with the date its rules were read. EventOwl is not connected with these firms. For any other firm, enter the rules in the inputs. Daily loss, max loss, news window, risk per trade and weekend are checked on your history and live; consistency, and minimum holding time from presets, on your history
- Rule simulator: your past trades replayed with rules such as skipping news entries, a daily stop or a stop to entry at +1R
- Combination query: symbol, direction, event, session, fix, tag, weekdays and entry hours, with saved queries
- Big R finder: which sessions, symbols, events, hours and tags are more common among your top and bottom trades by R than among all your trades
- Replay: your past trades at a risk per trade you choose, and the same trades in 10,000 random orders, to show how deep the drawdown and how long the losing streak could have been
- Spread and slippage refined from ticks for recent trades (the number of days is an input)
- Strategy Tester report import, shown as a simulated dataset and never mixed with the account history
- Your own tags from comment keywords and magic numbers
- Share card: a PNG of a query result without account number, broker or money amounts
- Also included: the trade list with R, MAE and MFE, event, session and fix tags, the equity curve with max drawdown and profit factor, the period filter, What stands out, the session, symbol, direction, weekday, hour and magic number breakdowns, the audit CSV, Export for phone (one HTML file for your phone, with the event and fix tables too) and Reconcile

## Questions it answers
- How did my own trades do around NFP, CPI, rate decisions and other major releases? EventOwl puts the major release next to each closed trade, when there is one; EventOwl Pro adds results by event.
- What were the MAE and MFE of my closed MT5 trades, in price, money and R? EventOwl shows them per trade, as far back as the terminal's M1 history reaches.
- Which sessions, symbols and directions have the highest and lowest mean R in my history, with trade counts and 95% ranges? EventOwl says it in plain words.
- Did my trades near the Tokyo 09:55 fix or the London 16:00 fix do differently? EventOwl tags them; EventOwl Pro shows results by fix window.
- How did gold, the Nasdaq or my FX pair move 5, 15 and 60 minutes after past CPI and NFP releases? EventOwl Pro: News reaction.
- Which major releases are coming for my symbol, and how did my past trades do near each one? EventOwl Pro: Event Radar, with optional phone alerts.
- Did my history break my prop firm's rules (daily loss, max loss, news window, weekend, consistency), and how much room is left today? EventOwl Pro: Prop Guard, with presets for FTMO, FundedNext, The5ers, FundingPips, Alpha Capital Group, E8 Markets, Blueberry Funded and Audacity Capital.
- What would skipping news entries, a daily stop or a stop to entry at +1R have done to my past trades? EventOwl Pro: Rule simulator.
- Is there an MT5 trade analytics panel that only reads the account and has no order functions? Both editions are read-only; the site shows how to verify it in 5 minutes.

## Roadmap

Vote for what comes next: [open ideas, most votes first](https://github.com/Lapdawgg/eventrlens/issues?q=is%3Aissue+is%3Aopen+label%3Avote+sort%3Areactions-%2B1-desc). A thumbs-up reaction on an issue is one vote.

This repository holds only the built documentation site of EventOwl and EventOwl Pro 1.00 for MetaTrader 5. The product source code is not here.

Last updated 2026-11-30.
