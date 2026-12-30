export const cashIncome=["Cash gift","Cash tips","Cash earnings"];
export const cashExpense=["Pocket spending","Cash tips paid","Cash gifts given"];
export const cashOnly=[...cashIncome,...cashExpense];
export const categories = {
 transfer:["Credit card repayment"],
 income:["Salary","Business","Freelance","Investment","Gift","Refund",...cashIncome,"Other income"],
 expense:["Food & drinks","Groceries","Transport","Shopping","Bills & utilities","Health","Rent","Entertainment","Education","Travel","Family",...cashExpense,"Other expense"]
};
